"use client";

/**
 * The app: the top bar, the page library, the desk, and the inspector, around
 * the tab's workspace. Each piece owns its own state (see components/workbench):
 * layout and shortcuts here, pose and camera in the stage, scoring in the
 * model lens.
 */

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeImport, MAX_IMPORT_FILE_BYTES } from "@/lib/archive";
import type { A4MarkDetail } from "@/lib/render";
import {
  type ModelCard,
  type FindingResult,
  type PluginId,
  pluginIdOf,
  RESTATE_SIMILARITY,
  type TransformResult,
  SEMANTIC_REPETITION,
} from "@/lib/models";
import { SAMPLE_PAIRS, TEMPLATES } from "@/lib/content";
import { isLetterPath, type Letter, LetterState, type SealVerdict } from "@/lib/desk";
import {
  SETTINGS,
  DEFAULT_SERVE_PORT,
  baseName,
  copyNameFor,
  type FilePath,
  fileRef,
  sameRef,
  servedConnection,
  type PageName,
  type PageRef,
} from "@/lib/persist";
import { type SharePageInput, ShareError, shareLink } from "@/lib/share";
import { runReported, type Slot } from "@/lib/workspace";
import type { A4SheetHandle } from "./A4Sheet";
import { formatByteLimit } from "./analysis-copy";
import { ComparePanel } from "./ComparePanel";
import { ConsentDialog } from "./ConsentDialog";
import { sameLetterDay, sealedNotice } from "./desk-copy";
import { LibraryPanel, type FolderActions, type LibraryActions, type PageActions } from "./LibraryPanel";
// Named apart from the Library panel's actions below.
import { libraryActions as actionNames, libraryConfirm, libraryNotices } from "./library-copy";
import { LetterCaption, LetterLine, LetterViewBar } from "./LetterView";
import { LensLegend, MetricsPanel } from "./MetricsPanel";
import { ModelsPanel, SemanticSummaryView } from "./ModelsPanel";
import { PenJobChip, PenPanel } from "./PenPanel";
import { penResultNotice, penSuffix, publisherNote } from "./plugin-copy";
import { badConnection } from "./served-copy";
import { CLIPBOARD_BLOCKED, copiedNotice, savedSharedCopies } from "./share-copy";
import { NextSessionDialog, PostmarkDialog } from "./LetterDialogs";
import { SealDialog, SealedChip } from "./SealDialog";
import { useModels } from "./useModels";
import { useSetting } from "./useSetting";
import { NO_WEBGPU } from "./view-copy";
import { saveFile } from "./workbench/download";
import { FocusLens } from "./workbench/FocusLens";
import { PageCard, RowReadout } from "./workbench/MarginCards";
import { MarginReel } from "./workbench/MarginReel";
import { HelpMenu, PageMenu, ViewMenu } from "./workbench/menus";
import { SheetStage } from "./workbench/SheetStage";
import { letterViewShown, stageOf } from "./workbench/stage";
import { DocTitle, Topbar } from "./workbench/Topbar";
import { useAnalysis } from "./workbench/useAnalysis";
import { useLayout } from "./workbench/useLayout";
import { lensSources } from "./workbench/model-lens";
import { useLineFocus } from "./workbench/useLineFocus";
import { useMarginMarks } from "./workbench/useMarginMarks";
import { useModelLens } from "./workbench/useModelLens";
import { usePendingConsent } from "./workbench/usePendingConsent";
import { usePens } from "./workbench/usePens";
import { DemoGuide } from "./workbench/DemoGuide";
import { type GuideSignal, guideStep, guideTarget, NO_SIGNALS, withSignal } from "./workbench/demo-guide";
import { DemoNote } from "./workbench/DemoNote";
import { IntroDeck } from "./workbench/IntroDeck";
import { SharedBanner } from "./workbench/SharedBanner";
import { useServeLink } from "./workbench/useServeLink";
import { useSharedView } from "./workbench/useSharedView";
import { useShortcuts } from "./workbench/useShortcuts";
import { type DemoSession, introSeen, markIntroSeen, startOverDemo } from "./workspace/demo-workspace";
import { useWorkspaceApi } from "./workspace/useWorkspace";

type Toast = { message: string; tone: "info" | "warn" };

/** The letter view's captions: the opened letter's, and the letter before it's in A. */
function letterCaptions(viewSlot: Slot, opened: Letter, before: Letter | null): Partial<Record<Slot, ReactNode>> {
  const withTime = before !== null && sameLetterDay(before.path, opened.path);
  return {
    [viewSlot]: <LetterCaption letter={opened} withTime={withTime} />,
    ...(before ? { a: <LetterCaption letter={before} withTime={withTime} /> } : {}),
  };
}

function useToast() {
  const [toast, setToast] = useState<Toast | null>(null);
  const notify = useCallback((message: string, tone: "info" | "warn" = "info") => {
    setToast({ message, tone });
    window.setTimeout(() => setToast((t) => (t?.message === message ? null : t)), tone === "warn" ? 8000 : 2600);
  }, []);
  return [toast, notify] as const;
}

/**
 * The workbench, on the tab's own workspace, or with `demo`, on the Letters
 * demo's (README, "Letters demo"), which adds its note, opens the sample's
 * draft beside the accepted letter, and offers Start over instead of Close.
 * Opening a letter shows the letter view (letter-view spec): the same slots,
 * with only the letters, their captions, and one line of tools.
 */
export function Workbench({ demo = null }: { demo?: DemoSession | null }) {
  const [toast, notify] = useToast();
  const lib = useWorkspaceApi(notify, demo?.workspace ?? null);
  const layout = useLayout();
  const [presetId] = useSetting(SETTINGS.preset);
  const [grid] = useSetting(SETTINGS.grid);
  const [render] = useSetting(SETTINGS.render);
  const [gpuMissing, setGpuMissing] = useState(false);
  const [signer, setSigner] = useSetting(SETTINGS.signer);
  const [letterViewOn, setLetterViewOn] = useSetting(SETTINGS.letterView);
  /** The letter view marks what changed since the letter before (off whenever a letter opens). */
  const [showChanges, setShowChanges] = useState(false);
  /** The seal dialog is open for the active letter. */
  const [sealing, setSealing] = useState(false);
  /** The letter Postmark… shows, or null when it's closed. */
  const [postmarkPath, setPostmarkPath] = useState<FilePath | null>(null);
  const [showNextSession, setShowNextSession] = useState(false);
  // The demo's walkthrough (letters-demo spec): the introduction, open on arrival
  // until it's been seen in this page load, and the guide's progress, which
  // starts over with the Workbench on Start over.
  const [introOpen, setIntroOpen] = useState(() => demo !== null && !introSeen());
  const [guideSignals, setGuideSignals] = useState(NO_SIGNALS);
  const [guideFolded, setGuideFolded] = useState(false);
  const [guideFocus, setGuideFocus] = useState(0);
  const demoOn = demo !== null;
  const guideDid = useCallback(
    (signal: GuideSignal) => {
      if (demoOn) setGuideSignals((s) => withSignal(s, signal));
    },
    [demoOn],
  );
  const guide = guideStep(guideSignals);
  const closeIntro = () => {
    setIntroOpen(false);
    markIntroSeen();
    setGuideFocus((n) => n + 1);
  };
  /** "Save to folder…" was chosen: the Pages panel asks for a path. */
  const [saveRequest, setSaveRequest] = useState<{ name: PageName; slot: Slot } | null>(null);
  const sheetA = useRef<A4SheetHandle>(null);
  const sheetB = useRef<A4SheetHandle>(null);
  const handles = useMemo(() => ({ a: sheetA, b: sheetB }), []);

  const { setMode, setActive } = layout;
  // A share link's pages show read-only in place of the reader's own (see stage.ts).
  const sharedView = useSharedView(notify);
  useServeLink(lib.ready, lib.connectServed, notify);
  const stage = stageOf(lib.slots, layout, presetId, sharedView.view);
  const { shared, slots, compare, target, editable } = stage;
  const { ready } = lib;
  const { a: specA, b: specB } = stage.specs;
  /** Leave the shared view before a command that shows the reader's own pages. */
  const leaveShared = () => {
    if (shared) sharedView.close();
  };
  const spec = target === "a" ? specA : specB;
  const page = slots[target];
  const a = useAnalysis(slots.a.text, specA);
  const b = useAnalysis(slots.b.text, specB);
  const targetAnalysis = target === "a" ? a.analysis : b.analysis;
  const effectiveRender = gpuMissing ? "flat" : render;

  // Keep slot B open exactly while comparing (the reader's setting: a shared pair doesn't open one).
  const { ensureSlotB, closeSlotB, flushAll } = lib;
  const comparing = layout.compare;
  useEffect(() => {
    if (!ready) return;
    if (comparing) void ensureSlotB();
    else void closeSlotB();
  }, [ready, comparing, ensureSlotB, closeSlotB]);

  // --- Models --------------------------------------------------------------
  const models = useModels();
  // The installed plugins with their publisher notes, for the lenses, the pens, and their dialogs.
  const installedPlugins = useMemo(
    () => models.installed.map((v) => ({ card: v.card, publisher: publisherNote(v.knownName, v.publisherName) })),
    [models.installed],
  );
  const lensCards = useMemo(() => {
    const ready = (card: ModelCard) => models.status.get(pluginIdOf(card)) === "ready";
    const runnable = models.sandbox !== "unavailable";
    return [
      ...(ready(SEMANTIC_REPETITION.card) ? [{ card: SEMANTIC_REPETITION.card, publisher: null }] : []),
      ...installedPlugins.filter((p) => runnable && ready(p.card)),
    ];
  }, [models.status, installedPlugins, models.sandbox]);
  const sources = useMemo(() => lensSources(lensCards), [lensCards]);
  const modelLens = useModelLens({
    models,
    notify,
    sources,
    texts: { a: slots.a.text, b: slots.b.text },
    specs: { a: specA, b: specB },
    compare,
    target,
    // The margin stack chooses the built-in lens (useMarginMarks); a model lens overrides it.
    lens: "ink",
  });

  /** A card's "Show on the page": its first plane's lens. */
  function showPlugin(id: PluginId) {
    const source = sources.find((s) => s.pluginId === id);
    if (source) modelLens.show(source);
  }

  // The pens: one request each, owned here so it outlives the Models panel
  // (collapsing it, hiding the inspector, or focus mode don't stop it). A
  // result opens as B, beside its source as A.
  async function openPenResult(card: ModelCard, result: TransformResult, ref: PageRef | null) {
    // The dialog only opens for an open page, so a reference is always present.
    if (!ref) return;
    setMode("compare");
    if (!sameRef(slots.a.ref, ref)) {
      if (sameRef(slots.b.ref, ref)) await lib.swapSlots();
      else await lib.openInSlot("a", ref);
    }
    // Copies of folder files go to the library, named after the path.
    const name = await lib.createPage(copyNameFor(ref, penSuffix(card)), result.text, "b");
    setActive("b");
    if (!name) return;
    notify(penResultNotice(name, result), result.fits ? "info" : "warn");
  }
  const pens = usePens({ host: models.host, installed: installedPlugins, spec, onResult: openPenResult });
  // The one consent dialog: the lens's pending score, else a pen's request.
  const consent = usePendingConsent(
    modelLens.consent
      ? {
          request: {
            card: modelLens.consent.source.card,
            publisher: modelLens.consent.source.publisher,
            pageName: slots[modelLens.consent.slot].label ?? "page",
            characters: modelLens.consent.text.length,
            action: "score",
          },
          send: () => void modelLens.send(),
          dismiss: modelLens.cancel,
        }
      : null,
    pens,
  );

  // --- Share links ---------------------------------------------------------

  /** Copy a link to the pages in `which` (one slot, or A then B): a sealed letter carries its seal. */
  async function copyShareLink(which: readonly Slot[]) {
    const specs = { a: specA, b: specB };
    try {
      const pages: SharePageInput[] = [];
      for (const slot of which) {
        const snapshot = slots[slot];
        const sealed = await lib.letterForShare(slot);
        const name = snapshot.ref?.kind === "file" ? baseName(snapshot.ref.path) : (snapshot.name ?? "Untitled");
        pages.push({
          name,
          preset: specs[slot].id,
          paper: specs[slot].paper,
          bytes: sealed?.bytes ?? new TextEncoder().encode(snapshot.text),
          ...(sealed ? { postmark: sealed.postmark } : {}),
        });
      }
      const link = await shareLink(pages, window.location.origin);
      await navigator.clipboard.writeText(link);
      notify(
        copiedNotice(
          pages.map((p) => p.name),
          link.length,
        ),
      );
    } catch (error) {
      if (error instanceof ShareError) notify(error.message, "warn");
      else notify(CLIPBOARD_BLOCKED, "warn");
    }
  }

  function selectLaterUnit(pair: FindingResult) {
    const later = pair.spans[pair.spans.length - 1];
    if (later) handles[target].current?.select(later.start, later.end);
  }

  // --- Page commands ---------------------------------------------------------

  /** Save a copy: each shared page becomes a library page under its own name (made unique), opened. */
  async function saveSharedCopy() {
    if (!shared) return;
    const pages = shared.pages;
    sharedView.close();
    if (pages.length === 2) setMode("compare");
    const saved: string[] = [];
    for (const [i, page] of pages.entries()) {
      const name = await lib.createPage(page.name.replace(/\.(md|mdc)$/i, ""), page.text, i === 0 ? "a" : "b");
      if (name) saved.push(name);
    }
    setActive("a");
    if (saved.length > 0) notify(savedSharedCopies(saved));
  }

  async function newPage(desired: string, text: string) {
    leaveShared();
    const name = await lib.createPage(desired, text, target);
    if (name) notify(libraryNotices.created(name));
  }

  async function loadPair(id: string) {
    leaveShared();
    const pair = SAMPLE_PAIRS.find((x) => x.id === id);
    if (!pair) return;
    setMode("compare");
    await lib.createPage("Incident (JSON)", pair.a, "a");
    await lib.createPage("Incident (narrative)", pair.b, "b");
  }

  function clearPage() {
    if (!editable || page.readOnly || !page.label || page.text === "") return;
    if (!window.confirm(libraryConfirm.clearPage(page.label))) return;
    lib.edit(target, "");
    handles[target].current?.focus();
  }

  async function exportAll() {
    const archive = await runReported(
      async () => {
        const built = await lib.exportAll();
        saveFile(new Blob([built.bytes as BlobPart], { type: "application/zip" }), built.fileName);
        return built;
      },
      notify,
      actionNames.exportPages,
    );
    if (archive) notify(libraryNotices.exported(archive.count, archive.fileName));
  }

  async function importFile(file: File) {
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      notify(libraryNotices.importTooLarge(file.name, formatByteLimit(MAX_IMPORT_FILE_BYTES)), "warn");
      return;
    }
    const report = await runReported(
      async () => lib.importArchive(new Uint8Array(await file.arrayBuffer())),
      notify,
      actionNames.importFile(file.name),
    );
    if (!report) return;
    notify(
      describeImport(report),
      report.skipped.length || report.created.some((c) => c.renamedFrom) ? "warn" : "info",
    );
  }

  function trashPage(name: PageName) {
    if (window.confirm(libraryConfirm.trashPage(name))) {
      void lib.trashPage(name);
    }
  }

  /** Open a page in a slot: the workbench shows (opening a letter returns to the letter view). */
  function openInSlot(slot: Slot, ref: PageRef) {
    leaveShared();
    setLetterViewOn(false);
    setActive(slot);
    void lib.openInSlot(slot, ref, actionNames.openNamed(ref.kind === "file" ? ref.path : ref.name)).then(() => {
      if (layout.narrow) layout.setLibrary(false);
    });
  }

  /**
   * Open a letter in the letter view: in B beside the letter before it in A,
   * or on its own in Single when it's the first.
   */
  async function openLetter(ref: PageRef) {
    if (ref.kind !== "file") return;
    leaveShared();
    layout.setFocus(false);
    setShowChanges(false);
    const paths = lib.folder.letters.map((l) => l.path);
    const before = paths[paths.indexOf(ref.path) - 1];
    // The listed file for that path, whose path is already a checked FilePath.
    const previous = lib.folder.files.find((f) => f.path === before)?.path;
    if (!previous) {
      setMode("single");
      openInSlot("a", ref);
      setLetterViewOn(true);
      return;
    }
    setMode("compare");
    setLetterViewOn(true);
    await lib.openInSlot("a", fileRef(previous), actionNames.openNamed(previous));
    await lib.openInSlot("b", ref, actionNames.openNamed(ref.path));
    setActive("b");
    if (layout.narrow) layout.setLibrary(false);
  }

  /** The active page's letter, when it is one. */
  const activePath = page.ref?.kind === "file" && isLetterPath(page.ref.path) ? page.ref.path : null;
  const activeLetter = activePath ? (lib.folder.letters.find((l) => l.path === activePath) ?? null) : null;
  const { postmarkOf } = lib;
  const readPostmark = useCallback(
    () => (postmarkPath ? postmarkOf(postmarkPath) : Promise.resolve({ value: null, error: null })),
    [postmarkOf, postmarkPath],
  );
  function openPostmark(path: FilePath) {
    setPostmarkPath(path);
    guideDid("postmark");
  }
  function openNextSession() {
    setShowNextSession(true);
    guideDid("nextSession");
  }
  /** Open a listed letter by its path (the letter view's Letters list). */
  function openLetterAt(path: string) {
    const file = lib.folder.files.find((f) => f.path === path);
    if (file) void openLetter(fileRef(file.path));
  }

  // The demo opens on its draft, beside the accepted letter before it, once the sample is listed.
  const draftPath = demo?.letters.draft ?? null;
  const draftFile = draftPath ? lib.folder.files.find((f) => f.path === draftPath) : undefined;
  const arrived = useRef(false);
  const arrive = useRef<() => void>(() => {});
  arrive.current = () => {
    if (draftFile) void openLetter(fileRef(draftFile.path));
  };
  useEffect(() => {
    if (arrived.current || !lib.ready || !draftFile) return;
    arrived.current = true;
    arrive.current();
  }, [lib.ready, draftFile]);
  // The guide moves past sealing once the demo's draft has a postmark, accepted or returned.
  const draftState = draftPath ? lib.folder.letters.find((l) => l.path === draftPath)?.state : undefined;
  useEffect(() => {
    if (draftState !== undefined && draftState !== LetterState.DRAFT) guideDid("sealed");
  }, [draftState, guideDid]);

  // The letter view: the opened letter is B in Compare (A is the letter before it), or A on its own.
  const viewSlot: Slot = compare ? "b" : "a";
  const letterIn = (slot: Slot): Letter | null => {
    const ref = slots[slot].ref;
    if (ref?.kind !== "file" || !isLetterPath(ref.path)) return null;
    return lib.folder.letters.find((l) => l.path === ref.path) ?? null;
  };
  const viewLetter = letterIn(viewSlot);
  const letterView = letterViewShown({
    setting: letterViewOn,
    activeIsLetter: viewLetter !== null,
    shared: shared !== null,
  });
  const beforeLetter = letterView && compare ? letterIn("a") : null;
  // The letter view acts on the opened letter: after a reload the active slot starts as A.
  useEffect(() => {
    if (letterView && target !== viewSlot) setActive(viewSlot);
  }, [letterView, target, viewSlot, setActive]);
  const { setLetterChrome } = layout;
  useEffect(() => setLetterChrome(letterView), [letterView, setLetterChrome]);
  // Show changes turned on in the letter view moves the guide past "See what changed".
  useEffect(() => {
    if (letterView && showChanges) guideDid("changes");
  }, [letterView, showChanges, guideDid]);

  // The margin marks: each sheet's readout, marks, lens, and the page card (margin-marks spec).
  const [focusedRow, setFocusedRow] = useState<{ slot: Slot; row: number } | null>(null);
  const margin = useMarginMarks({
    texts: { a: slots.a.text, b: slots.b.text },
    specs: { a: specA, b: specB },
    compare,
    letterView,
    letterPair: compare && letterIn("a") !== null && letterIn("b") !== null,
    showChanges,
    semantic: modelLens.semantic,
    restateAt: RESTATE_SIMILARITY,
    focused: focusedRow,
    model: { active: modelLens.active !== null, lens: modelLens.sheetLens, planes: modelLens.planes },
  });
  const { closeCard, openCard, ringRow } = margin;

  // The line focus: one line in the lens, by slowing on its mark or by the keys (line-focus spec).
  const semanticA = margin.readouts.a.semantic;
  const semanticB = margin.readouts.b.semantic;
  const restateAt = useMemo(
    () => ({ a: semanticA ? RESTATE_SIMILARITY : null, b: semanticB ? RESTATE_SIMILARITY : null }),
    [semanticA, semanticB],
  );
  const lineFocus = useLineFocus({
    texts: { a: slots.a.text, b: slots.b.text },
    specs: { a: specA, b: specB },
    readouts: margin.readouts,
    hover: margin.marksMode !== "hidden",
    active: target,
    handles,
  });
  const focusSlot = lineFocus.focus?.slot ?? null;
  const focusRow = lineFocus.focus?.row ?? null;
  useEffect(() => {
    setFocusedRow((f) => {
      if (focusSlot === null || focusRow === null) return null;
      return f?.slot === focusSlot && f.row === focusRow ? f : { slot: focusSlot, row: focusRow };
    });
    // The ring Go to row left goes with the focus.
    if (focusSlot === null) ringRow("a", null);
  }, [focusSlot, focusRow, ringRow]);

  // The focused row's readout, for the lens's rail.
  const focusReading = lineFocus.focus ? margin.readouts[lineFocus.focus.slot].rows[lineFocus.focus.row] : undefined;
  const focusReadout =
    lineFocus.focus && focusReading ? (
      <RowReadout
        row={focusReading}
        stack={margin.effectiveStack}
        cols={stage.specs[lineFocus.focus.slot].cols}
        reference={margin.referenceKind(lineFocus.focus.slot)}
        restateAt={restateAt[lineFocus.focus.slot]}
        marked={margin.marked?.slot === lineFocus.focus.slot ? margin.marked.term : null}
        onPage={letterView ? showChanges : margin.onPage}
        onGoTo={(row) => {
          const from = lineFocus.focus;
          if (from) ringRow(from.slot, from.row);
          lineFocus.goTo(row);
        }}
        onMark={(term) => lineFocus.focus && margin.toggleMark(lineFocus.focus.slot, term)}
        onTogglePage={() => (letterView ? setShowChanges((on) => !on) : margin.setOnPage(!margin.onPage))}
      />
    ) : null;

  /** The pointer reached a mark on sheet `slot`, or left its marks. */
  function onMark(slot: Slot, detail: A4MarkDetail) {
    lineFocus.onMark(slot, detail);
    if (detail.target === "page" && detail.bounds) openCard({ slot, kind: "page", row: null, bounds: detail.bounds });
    else margin.closeSoon();
  }

  useShortcuts({
    save: () =>
      void flushAll().then((saved) =>
        saved ? notify(libraryNotices.saved) : notify(libraryNotices.saveFailed, "warn"),
      ),
    // The letter view has nothing more to hide.
    toggleFocus: () => {
      if (!letterView) layout.setFocus(!layout.focus);
    },
    escape: () => {
      if (lineFocus.focus) lineFocus.leave();
      else if (margin.card) closeCard();
      else layout.dismiss();
    },
    lineFocus: { focused: lineFocus.focus !== null, toggle: lineFocus.toggle, act: lineFocus.act },
  });

  async function seal(verdict: SealVerdict, reason: string, name: string): Promise<string | null> {
    const error = await lib.sealLetter(target, { verdict, reason, signer: name });
    if (error) return error;
    setSigner(name);
    setSealing(false);
    if (verdict === "accepted" && effectiveRender === "3d") handles[target].current?.fold();
    notify(sealedNotice(verdict, page.label));
    return null;
  }

  async function duplicate(ref: PageRef) {
    if (ref.kind === "library") {
      await lib.duplicatePage(ref, actionNames.duplicate(ref.name));
      return;
    }
    const name = await lib.duplicatePage(ref, actionNames.copyIntoLibrary(ref.path));
    if (name) notify(libraryNotices.copiedIntoLibrary(ref.path, name));
  }

  const pageActions: PageActions = {
    create: () => void newPage("Untitled", ""),
    rename: lib.renamePage,
    duplicate: (ref) => void duplicate(ref),
    trash: trashPage,
    restore: (id) => void lib.restorePage(id),
    purge: (ids) => void lib.purgePages(ids),
    exportAll: () => void exportAll(),
    importArchive: (file) => void importFile(file),
  };

  const libraryActions: LibraryActions = {
    switchTo: (kind) => void lib.switchLibrary(kind),
    connect: async (address, token) => {
      const connection = servedConnection(address, token);
      // The form checks the server first: if A4 can't use it, the form stays open and says why.
      return connection ? lib.connectByHand(connection) : badConnection(DEFAULT_SERVE_PORT);
    },
    disconnect: () => void lib.disconnectServed(),
  };

  const folderActions: FolderActions = {
    pick: () => void lib.openFolder(),
    reconnect: () => void lib.reconnectFolder(),
    close: () => void lib.closeFolder(),
    createFile: (path) => lib.createFile(path, "", target),
    createLetter: () => lib.createLetter(TEMPLATES.find((t) => t.id === "handoff")?.text ?? "", target),
    openLetter: (ref) => void openLetter(ref),
    showNextSession: openNextSession,
    saveTo: async (path) => {
      if (!saveRequest) return null;
      const error = await lib.saveToFolder(saveRequest.name, path, saveRequest.slot);
      if (!error) setSaveRequest(null);
      return error;
    },
    cancelSave: () => setSaveRequest(null),
  };

  function onSheetRender(reported: "3d" | "flat") {
    if (reported === "flat" && render === "3d" && !gpuMissing) {
      setGpuMissing(true);
      notify(NO_WEBGPU, "warn");
    }
  }

  const folderState = lib.folder.state;
  const folderName =
    folderState.status === "connected" || folderState.status === "reconnect" ? folderState.name : "Folder";
  const { focus } = layout;
  const showLibrary = layout.library && !focus && !letterView;
  const showInspector = layout.inspector && !focus && !letterView;
  const legendShown = !letterView && (Boolean(modelLens.active) || margin.legendLens !== null);

  // A letter in the active slot: a draft can be sealed; anything else shows its seal.
  let letterActions: ReactNode = null;
  if (activeLetter && (page.readOnly || activeLetter.state !== LetterState.DRAFT)) {
    letterActions = (
      <>
        <SealedChip letter={activeLetter} />
        {activeLetter.state !== LetterState.DRAFT ? (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => activePath && openPostmark(activePath)}
            title="Who sealed this letter, when, and the digest of the bytes they sealed"
          >
            Postmark…
          </button>
        ) : null}
      </>
    );
  } else if (activeLetter) {
    letterActions = (
      <button
        type="button"
        className="btn btn-outline"
        onClick={() => setSealing(true)}
        title="Accept or return this letter"
      >
        Seal…
      </button>
    );
  }

  // Above the sheets: the letter view's bar (with the demo's note), the demo's note, or a share link's banner.
  const demoNote = demo ? <DemoNote onStartOver={() => void startOverDemo()} /> : null;
  let notice: ReactNode = null;
  if (letterView && viewLetter) {
    notice = (
      <LetterViewBar
        letters={lib.folder.letters}
        current={viewLetter.path}
        onOpen={openLetterAt}
        onWorkbench={() => setLetterViewOn(false)}
        note={demoNote}
      />
    );
  } else if (demo) {
    notice = demoNote;
  } else if (shared) {
    notice = <SharedBanner view={shared} onSave={() => void saveSharedCopy()} onClose={sharedView.close} />;
  }

  return (
    <div
      className="app"
      data-focus={focus ? "" : undefined}
      data-letter-view={letterView ? "" : undefined}
      data-print="flow"
    >
      {!focus && !letterView ? (
        <Topbar
          layout={stage.layout}
          title={<DocTitle page={page} folderName={folderName} onRename={lib.renamePage} />}
          pens={pens}
          verdict={targetAnalysis.assessment.verdict}
          fullLoads={demo !== null}
        >
          <PageMenu
            page={page}
            notify={notify}
            onNewPage={(desired, text) => void newPage(desired, text)}
            onLoadPair={(id) => void loadPair(id)}
            onClear={editable && !page.readOnly ? clearPage : null}
            saveToFolder={
              folderState.status === "connected" && page.ref?.kind === "library"
                ? {
                    folder: folderState.name,
                    onSelect: () => {
                      if (page.ref?.kind !== "library") return;
                      setSaveRequest({ name: page.ref.name, slot: target });
                      layout.setLibrary(true);
                    },
                  }
                : null
            }
            onShare={
              page.ref
                ? {
                    page: () => void copyShareLink([target]),
                    pair: compare && slots.a.ref && slots.b.ref ? () => void copyShareLink(["a", "b"]) : null,
                  }
                : null
            }
          />
          <ViewMenu layout={layout} gpuMissing={gpuMissing} />
          <HelpMenu fullLoads={demo !== null} />
        </Topbar>
      ) : null}

      <div
        className={`workspace${showLibrary ? " with-library" : ""}${showInspector ? " with-inspector" : ""}`}
        data-print="flow"
      >
        {showLibrary ? (
          <LibraryPanel
            pages={lib.pages}
            trash={lib.trash}
            storage={lib.storage}
            served={lib.served}
            folder={lib.folder}
            open={{ a: slots.a.ref, b: compare ? slots.b.ref : null }}
            compare={compare}
            activeSlot={target}
            saveRequest={saveRequest}
            onOpen={(ref, slot) => openInSlot(slot, ref)}
            onHide={() => layout.setLibrary(false)}
            demo={demo ? { onStartOver: () => void startOverDemo() } : null}
            pageActions={pageActions}
            libraryActions={libraryActions}
            folderActions={folderActions}
          />
        ) : null}

        <SheetStage
          handles={handles}
          slots={slots}
          analyses={{ a: a.analysis, b: b.analysis }}
          compare={compare}
          target={target}
          ready={ready}
          failure={lib.failure}
          specs={{ a: specA, b: specB }}
          lens={modelLens.sheetLens}
          planes={modelLens.planes}
          margins={margin.sheets}
          marksMode={margin.marksMode}
          onMark={onMark}
          deskLead={
            letterView
              ? null
              : (light) => (
                  <MarginReel
                    stack={margin.stack}
                    onStack={margin.setStack}
                    markers={margin.markers}
                    onMarkers={margin.setMarkers}
                    light={light}
                  />
                )
          }
          render={effectiveRender}
          zoom={layout.sheetMm(effectiveRender === "flat")}
          grid={grid}
          pages={lib.pages}
          folder={lib.folder}
          deskRef={layout.deskRef}
          stageHeight={layout.stageHeight}
          focus={focus}
          posePanel={layout.posePanel}
          onPosePanel={layout.setPosePanel}
          onOpen={(slot, ref) => openInSlot(slot, ref)}
          onEdit={editable ? lib.edit : () => {}}
          onActivate={letterView ? () => {} : setActive}
          onRender={onSheetRender}
          deskActions={letterActions}
          notice={notice}
          letterView={
            letterView && viewLetter
              ? {
                  captions: letterCaptions(viewSlot, viewLetter, beforeLetter),
                  lineSlot: viewSlot,
                  line: (
                    <LetterLine
                      letter={viewLetter}
                      rowsUsed={(viewSlot === "a" ? a : b).analysis.metrics.rowsUsed}
                      rows={stage.specs[viewSlot].rows}
                      hasBefore={beforeLetter !== null}
                      showChanges={showChanges}
                      onToggleChanges={() => setShowChanges((on) => !on)}
                      onSeal={() => setSealing(true)}
                      onPostmark={() => activePath && openPostmark(activePath)}
                      onNextSession={openNextSession}
                      lit={demo && !introOpen ? guideTarget(guide) : null}
                    />
                  ),
                }
              : null
          }
        >
          {legendShown && !focus ? (
            <figure className="lens-chip" aria-label="Lens legend" data-print="hide">
              <LensLegend lens={margin.legendLens ?? "ink"} model={modelLens.legend} />
              {modelLens.remoteStale ? (
                <button type="button" className="btn btn-outline" onClick={modelLens.rescore}>
                  Score again…
                </button>
              ) : null}
            </figure>
          ) : null}
          <FocusLens
            focus={lineFocus.focus}
            shown={compare ? ["a", "b"] : ["a"]}
            texts={{ a: slots.a.text, b: slots.b.text }}
            rows={lineFocus.rows}
            specs={stage.specs}
            marks={{ a: margin.sheets.a.marks, b: margin.sheets.b.marks }}
            handles={handles}
            rail={focusReadout}
            onScroll={lineFocus.scrollTo}
            onPress={lineFocus.press}
            onEnter={lineFocus.lensEnter}
            onLeave={lineFocus.lensLeave}
          />
          {demo && letterView && viewLetter ? (
            <DemoGuide
              step={guide}
              pages={() =>
                (compare ? (["a", "b"] as const) : (["a"] as const)).map(
                  (s) => handles[s].current?.pageBounds() ?? null,
                )
              }
              folded={guideFolded}
              onFold={setGuideFolded}
              onRead={() => guideDid("read")}
              onReplay={() => setIntroOpen(true)}
              focusKey={guideFocus}
            />
          ) : null}
          {focus && !letterView ? (
            <div className="focus-bar" data-print="hide">
              {pens.map((pen) => (
                <PenJobChip key={pen.id} card={pen.card} job={pen.job} />
              ))}
              <button type="button" className="btn btn-outline focus-exit" onClick={() => layout.setFocus(false)}>
                Exit focus (Esc)
              </button>
            </div>
          ) : null}
        </SheetStage>

        {margin.card?.kind === "page" ? (
          <PageCard
            readout={margin.readouts[margin.card.slot]}
            verdict={(margin.card.slot === "a" ? a : b).analysis.assessment.verdict}
            reference={margin.referenceKind(margin.card.slot)}
            bounds={margin.card.bounds}
            onEnter={margin.keepOpen}
            onLeave={margin.closeSoon}
          />
        ) : null}

        {showInspector ? (
          <aside className="inspector" aria-label="Inspector" data-print="hide">
            <div className="inspector-head eyebrow">
              <span>Inspector</span>
              <button
                type="button"
                className="btn"
                onClick={() => layout.setInspector(false)}
                aria-label="Close the inspector"
              >
                ×
              </button>
            </div>
            {compare ? (
              <ComparePanel
                a={a.analysis}
                b={b.analysis}
                compressA={a.compress}
                compressB={b.compress}
                actions={
                  editable
                    ? {
                        swap: () => void lib.swapSlots(),
                        copyAToB: () => {
                          const ref = slots.a.ref;
                          if (ref) void lib.duplicatePage(ref, actionNames.copyAToB, "b");
                        },
                      }
                    : null
                }
              />
            ) : (
              <MetricsPanel analysis={a.analysis} spec={specA} compress={a.compress} />
            )}
            <ModelsPanel
              models={models}
              activeLens={modelLens.active?.pluginId ?? null}
              onScore={showPlugin}
              notify={notify}
              slots={
                new Map<PluginId, ReactNode>([
                  ...pens.map(
                    (pen) =>
                      [
                        pen.id,
                        <PenPanel key={pen.id} pen={pen} page={{ name: page.label, ref: page.ref, text: page.text }} />,
                      ] as const,
                  ),
                  [
                    SEMANTIC_REPETITION.id,
                    modelLens.summary ? (
                      <SemanticSummaryView summary={modelLens.summary} onSelectPair={selectLaterUnit} />
                    ) : null,
                  ],
                ])
              }
            />
          </aside>
        ) : null}
      </div>

      <ConsentDialog
        request={consent?.request ?? null}
        onSend={() => consent?.send()}
        onCancel={() => consent?.dismiss()}
      />

      <SealDialog
        open={sealing && activeLetter !== null && !page.readOnly}
        letterName={activePath ? activePath.slice(activePath.lastIndexOf("/") + 1) : ""}
        overBy={targetAnalysis.metrics.overflow}
        signer={signer}
        onSeal={seal}
        onClose={() => setSealing(false)}
      />

      <PostmarkDialog
        open={postmarkPath !== null}
        letterPath={postmarkPath ?? ""}
        read={readPostmark}
        onClose={() => setPostmarkPath(null)}
      />

      {demo ? <IntroDeck open={introOpen} onClose={closeIntro} /> : null}

      <NextSessionDialog
        open={showNextSession}
        read={lib.nextSession}
        stamp={lib.folder.letters}
        onClose={() => setShowNextSession(false)}
      />

      {toast ? (
        <div className="toast" role="status" data-tone={toast.tone} data-print="hide">
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
