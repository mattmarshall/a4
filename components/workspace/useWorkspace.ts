"use client";

/**
 * React adapters for the workspace (lib/workspace/workspace.ts).
 *
 * - `useWorkspace()`: the tab's workspace (or the one given, the Letters
 *   demo's) and its snapshot, through `useSyncExternalStore`. While
 *   prerendering and before the first client render, the snapshot is the
 *   starting one.
 * - `useNotices()`: workspace notices as toasts, in English.
 * - `useWorkspaceApi()`: the commands the Workbench calls, with failures
 *   reported as toasts.
 */

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { FilePath, LibrarySource, PageName, PageRef, ServedConnection, TrashId } from "@/lib/persist";
import {
  EMPTY_SLOT,
  describeError,
  NOT_READY,
  reportResult,
  type Notify,
  type Slot,
  type WorkspaceSnapshot,
  type Result,
} from "@/lib/workspace";
import type { PostmarkView, SealVerdict } from "@/lib/desk";
import { acquireWorkspace, releaseWorkspace, type BrowserWorkspace } from "./browser-workspace";
import { folderPicker, libraryActions } from "../library-copy";
import { connectFailed, servedActions } from "../served-copy";
import { describeNotice } from "./notices";

const STARTING: WorkspaceSnapshot = {
  status: { kind: "starting" },
  storage: null,
  library: { pages: [], trash: [] },
  slots: {
    a: EMPTY_SLOT,
    b: EMPTY_SLOT,
  },
  folder: { state: { status: "none" }, files: [], letters: [], stacks: [], partial: false, scanning: false },
  served: null,
};

const noop = () => () => {};

/**
 * A workspace the Workbench can drive: the tab's (folders from the picker) or
 * the Letters demo's (a memory folder). Only opening a picked folder depends
 * on the folder's handle type, and only the tab's workspace does that.
 */
export type AnyWorkspace = Omit<BrowserWorkspace, "openFolder">;

/** What a read-only command found, or the message saying why it couldn't read. */
export type Readout<T> = { readonly value: T; readonly error: null } | { readonly value: null; readonly error: string };

async function readout<T>(pending: Promise<Result<T>>): Promise<Readout<T>> {
  const result = await pending;
  return result.ok ? { value: result.value, error: null } : { value: null, error: describeError(result.error) };
}

function useWorkspace(provided: AnyWorkspace | null): {
  workspace: AnyWorkspace | null;
  /** The tab's own workspace, which opens picked folders; null when one was given. */
  browser: BrowserWorkspace | null;
  snapshot: WorkspaceSnapshot;
} {
  const [own, setOwn] = useState<BrowserWorkspace | null>(null);
  useEffect(() => {
    if (provided) return;
    const acquired = acquireWorkspace();
    setOwn(acquired);
    return () => releaseWorkspace(acquired);
  }, [provided]);
  const workspace = provided ?? own;
  const snapshot = useSyncExternalStore(
    workspace?.subscribe ?? noop,
    workspace?.getSnapshot ?? (() => STARTING),
    () => STARTING,
  );
  return { workspace, browser: provided ? null : own, snapshot };
}

/** Show workspace notices as toasts. */
function useNotices(workspace: AnyWorkspace | null, notify: Notify): void {
  useEffect(() => {
    if (!workspace) return;
    return workspace.subscribeNotices((notice) => {
      const { message, tone } = describeNotice(notice, window.location.origin);
      notify(message, tone);
    });
  }, [workspace, notify]);
}

/** Save when the tab is hidden or closing; check the folder when it comes back. */
function useTabLifecycle(workspace: AnyWorkspace | null): void {
  useEffect(() => {
    if (!workspace) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void workspace.hidden();
      else void workspace.visible();
    };
    const onPageHide = () => void workspace.hidden();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [workspace]);
}

function errorName(error: unknown): string | undefined {
  return error instanceof Error ? error.name : undefined;
}

/** The workspace's state and commands for the Workbench, with failures reported through `notify`. */
export function useWorkspaceApi(notify: Notify, provided: AnyWorkspace | null = null) {
  const { workspace, browser, snapshot } = useWorkspace(provided);
  useNotices(workspace, notify);
  useTabLifecycle(workspace);
  const ws = workspace;

  const run = useCallback(
    <T>(what: string, command: (w: AnyWorkspace) => Promise<Result<T>>) =>
      ws ? reportResult(command(ws), notify, what) : Promise.resolve(undefined),
    [ws, notify],
  );

  /** A command whose failure the caller shows inline: the message, or null on success. */
  const inline = useCallback(
    async <T>(command: (w: AnyWorkspace) => Promise<Result<T>>) => {
      if (!ws) return NOT_READY;
      const result = await command(ws);
      return result.ok ? null : describeError(result.error);
    },
    [ws],
  );

  /** Ask for a folder, and open it (replacing the open one). */
  const openFolder = useCallback(async () => {
    if (!browser) return;
    const picker = window.showDirectoryPicker;
    if (!picker) return;
    let handle: FileSystemDirectoryHandle;
    const asked = performance.now();
    try {
      handle = await picker({ mode: "readwrite", id: "a4-folder" });
    } catch (error) {
      if (errorName(error) === "AbortError") {
        // A cancel takes a person longer than this: the browser refused to show the picker.
        if (performance.now() - asked < 250) {
          notify(folderPicker.notShown, "warn");
        }
        return;
      }
      notify(folderPicker.pickFailed(describeError(error)), "warn");
      return;
    }
    const result = await browser.openFolder(handle);
    if (!result.ok) notify(folderPicker.openFailed(describeError(result.error)), "warn");
  }, [browser, notify]);

  // Commands keep their identity while the workspace and `notify` do, so effects can depend on them.
  const commands = useMemo(
    () => ({
      retry: () => void ws?.start(),
      edit: (slot: Slot, text: string) => ws?.edit(slot, text),
      openInSlot: (slot: Slot, target: PageRef | PageName | null, what: string = libraryActions.openPage) =>
        run(what, (w) => w.open(slot, target)),
      createPage: async (desired: string, text: string, slot: Slot = "a") =>
        (await run(libraryActions.createPage, (w) => w.createPage(desired, text, slot))) ?? null,
      renamePage: (from: PageName, input: string) => inline((w) => w.renamePage(from, input)),
      duplicatePage: (target: PageRef | PageName, what: string, slot?: Slot) =>
        run(what, (w) => w.duplicatePage(target, slot)),
      trashPage: (name: PageName) => run(libraryActions.trashPage(name), (w) => w.trashPage(name)),
      restorePage: (id: TrashId) => run(libraryActions.restorePage, (w) => w.restorePage(id)),
      purgePages: (ids: readonly TrashId[]) => run(libraryActions.purgePages(ids.length), (w) => w.purgePages(ids)),
      ensureSlotB: () => run(libraryActions.openPageB, (w) => w.ensureSlotB()),
      closeSlotB: () => ws?.closeSlotB() ?? Promise.resolve(),
      swapSlots: () => run(libraryActions.swapPages, (w) => w.swapSlots()),
      flushAll: () => ws?.flushAll() ?? Promise.resolve(false),
      exportAll: async () => {
        if (!ws) throw new Error(NOT_READY);
        const result = await ws.exportAll();
        if (!result.ok) throw result.error;
        return result.value;
      },
      importArchive: async (bytes: Uint8Array) => {
        if (!ws) throw new Error(NOT_READY);
        const result = await ws.importArchive(bytes);
        if (!result.ok) throw result.error;
        return result.value;
      },
      openFolder,
      reconnectFolder: () => run(libraryActions.reconnectFolder, (w) => w.reconnectFolder()),
      closeFolder: () => run(libraryActions.closeFolder, (w) => w.closeFolder()),
      createFile: (input: string, text: string, slot: Slot) => inline((w) => w.createFile(input, text, slot)),
      saveToFolder: (name: PageName, input: string, slot: Slot) => inline((w) => w.saveToFolder(name, input, slot)),
      createLetter: (text: string, slot: Slot) => inline((w) => w.createLetter(text, slot)),
      sealLetter: (slot: Slot, seal: { verdict: SealVerdict; reason: string; signer: string }) =>
        inline((w) => w.sealLetter(slot, seal)),
      switchLibrary: (kind: LibrarySource) =>
        run(kind === "browser" ? servedActions.switchToBrowser : servedActions.switchToServed, (w) =>
          w.switchLibrary(kind),
        ),
      /** From a connect link: remembered even when A4 can't use the server, with a notice saying why. */
      connectServed: (connection: ServedConnection) => run(servedActions.connect, (w) => w.connectServed(connection)),
      /** From the Connect form: null once connected, or why not, for the form to show. Nothing is remembered then. */
      connectByHand: async (connection: ServedConnection) => {
        if (!ws) return NOT_READY;
        const result = await ws.connectServed(connection, "form");
        if (!result.ok) return describeError(result.error);
        const outcome = result.value;
        return outcome.connected ? null : connectFailed(outcome.reason, outcome.message, window.location.origin);
      },
      disconnectServed: () => run(servedActions.disconnect, (w) => w.disconnectServed()),
      /** What the next session receives from the open folder (`a4 letters --latest`), or null. Reads only. */
      nextSession: (): Promise<Readout<string | null>> =>
        ws ? readout(ws.nextSession()) : Promise.resolve({ value: null, error: NOT_READY }),
      /** A letter's postmark, its digest now, and its parent's path, for Postmark…. Reads only. */
      postmarkOf: (path: FilePath): Promise<Readout<PostmarkView | null>> =>
        ws ? readout(ws.postmarkOf(path)) : Promise.resolve({ value: null, error: NOT_READY }),
      /** A sealed letter's exact bytes and postmark, for a share link; null for any other page. */
      letterForShare: async (slot: Slot) => {
        if (!ws) return null;
        const result = await ws.letterForShare(slot);
        return result.ok ? result.value : null;
      },
    }),
    [ws, run, inline, openFolder],
  );

  const status = snapshot.status;
  return {
    ready: status.kind === "ready",
    failure: status.kind === "failed" ? describeError(status.error) : null,
    pages: snapshot.library.pages,
    trash: snapshot.library.trash,
    slots: snapshot.slots,
    storage: snapshot.storage,
    folder: snapshot.folder,
    served: snapshot.served,
    ...commands,
  };
}
