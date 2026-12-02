"use client";

/**
 * The margin marks for the Workbench (margin-marks spec): the stack, Markers,
 * and Show on the page settings; each sheet's row readout and the marks,
 * lens, lens row, planes, and highlights it hands its sheet; the page card;
 * the ring left on a row after Go to row; and the marked word. A row's
 * readout shows in the line focus's lens (FocusLens), and the page card
 * beside the page mark; both draw from what this returns (MarginCards.tsx).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { marksFor, type PageReadout, rowReadout, type SimilarPair, STACK_LENS, termRanges } from "@/lib/analysis";
import { changesPlane } from "@/lib/desk";
import { layoutRows, type LensId, type MarginStack, type MarkersMode, type PageSpec } from "@/lib/page";
import { SETTINGS } from "@/lib/persist";
import type { A4Bounds, A4Highlight, A4Marks, A4Plane, LensAttr } from "@/lib/render";
import type { Slot } from "@/lib/workspace";
import type { ReferenceKind } from "../margin-copy";
import { useSetting } from "../useSetting";
import { CHANGES_PLANE, fitMarks, sheetMarks, stackFromLens, stackLens } from "./margin";

/** How long a card waits for the pointer to cross from a mark to the card (or back) before closing. */
const GRACE_MS = 150;

export interface MarginCard {
  readonly slot: Slot;
  readonly kind: "row" | "page";
  readonly row: number | null;
  readonly bounds: A4Bounds;
}

/** What one sheet shows for the margin: its marks, lens and lens row, planes, and highlights. */
export interface SheetMargin {
  readonly marks: A4Marks | null;
  readonly lens: LensAttr;
  readonly lensRow: number;
  readonly planes: Readonly<Record<string, A4Plane>> | undefined;
  readonly highlights: { readonly text: string; readonly ranges: readonly A4Highlight[] } | null;
}

export interface MarginInput {
  readonly texts: Readonly<Record<Slot, string>>;
  readonly specs: Readonly<Record<Slot, PageSpec>>;
  readonly compare: boolean;
  /** The letter view is showing (its marks are muted, and it has no reel). */
  readonly letterView: boolean;
  /** In Compare, sheet A holds the letter just before sheet B's letter. */
  readonly letterPair: boolean;
  /** The letter view's Show changes is on. */
  readonly showChanges: boolean;
  /** Each sheet's semantic pairs, while the Semantic lens has scored it. */
  readonly semantic: Readonly<Record<Slot, { readonly text: string; readonly pairs: readonly SimilarPair[] } | null>>;
  /** Similarity at which a line restates another. */
  readonly restateAt: number;
  /** The line in focus (useLineFocus), which previews the stack's lens. */
  readonly focused: { readonly slot: Slot; readonly row: number } | null;
  /** A model lens chosen in the Models panel, which the margin's lens gives way to. */
  readonly model: {
    readonly active: boolean;
    readonly lens: LensAttr;
    readonly planes: Readonly<Record<Slot, Readonly<Record<string, A4Plane>> | undefined>>;
  };
}

const OTHER: Record<Slot, Slot> = { a: "b", b: "a" };

export function useMarginMarks(input: MarginInput) {
  const { texts, specs, compare, letterView, letterPair, showChanges, semantic, restateAt, model, focused } = input;
  const [oldLens] = useSetting(SETTINGS.lens);
  const [storedStack, setStack] = useSetting(SETTINGS.marginStack);
  const [markers, setMarkers] = useSetting(SETTINGS.markers);
  const [onPage, setOnPage] = useSetting(SETTINGS.stackOnPage);

  // The first visit with stacks: the lens chosen before picks the first stack, once.
  useEffect(() => {
    if (storedStack !== null) return;
    const first = stackFromLens(oldLens as LensId);
    setStack(first.stack);
    setOnPage(first.onPage);
  }, [storedStack, oldLens, setStack, setOnPage]);
  const stack: MarginStack = storedStack ?? stackFromLens(oldLens as LensId).stack;

  // The letter view: Changes beside the letter before, Shape on its own; Shown reads as Muted.
  let effectiveStack: MarginStack = stack;
  if (letterView) effectiveStack = letterPair ? "changes" : "shape";
  let marksMode: MarkersMode = markers;
  if (letterView && markers === "shown") marksMode = "muted";

  // What each sheet's Changes compares against.
  const referenceOf = useCallback(
    (slot: Slot): { readonly text: string; readonly kind: ReferenceKind } | null => {
      if (!compare) return null;
      const kind: ReferenceKind = letterPair && slot === "b" ? "letter" : "sheet";
      return { text: texts[OTHER[slot]], kind };
    },
    [compare, letterPair, texts],
  );

  const readoutA = useMemo(() => {
    const ref = referenceOf("a");
    return rowReadout(texts.a, specs.a, {
      semantic: semantic.a ? { ...semantic.a, restateAt } : null,
      reference: ref?.text ?? null,
    });
  }, [texts.a, specs.a, semantic.a, restateAt, referenceOf]);
  const readoutB = useMemo(() => {
    const ref = referenceOf("b");
    return rowReadout(texts.b, specs.b, {
      semantic: semantic.b ? { ...semantic.b, restateAt } : null,
      reference: ref?.text ?? null,
    });
  }, [texts.b, specs.b, semantic.b, restateAt, referenceOf]);
  const readouts: Record<Slot, PageReadout> = useMemo(() => ({ a: readoutA, b: readoutB }), [readoutA, readoutB]);

  // The card, the ring it leaves on the row it came from, and the marked word.
  const [card, setCard] = useState<MarginCard | null>(null);
  const [ring, setRing] = useState<{ slot: Slot; row: number } | null>(null);
  const [marked, setMarked] = useState<{ slot: Slot; term: string } | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepOpen = useCallback(() => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
  }, []);
  const closeCard = useCallback(() => {
    keepOpen();
    setCard(null);
    setRing(null);
  }, [keepOpen]);
  const closeSoon = useCallback(() => {
    keepOpen();
    closing.current = setTimeout(closeCard, GRACE_MS);
  }, [keepOpen, closeCard]);
  useEffect(() => keepOpen, [keepOpen]);

  /** Open a row's card (none for a blank row, or with the marks hidden), or the page card. */
  const openCard = useCallback(
    (next: MarginCard) => {
      keepOpen();
      if (next.kind === "row") {
        const row = next.row === null ? undefined : readouts[next.slot].rows[next.row];
        if (!row || row.fill === 0 || marksMode === "hidden") {
          setCard(null);
          return;
        }
      }
      setCard(next);
    },
    [keepOpen, readouts, marksMode],
  );

  /** Ring row `row` of sheet `slot` (the row Go to row came from), or clear the ring. */
  const ringRow = useCallback((slot: Slot, row: number | null) => {
    setRing((r) => {
      if (row === null) return r === null ? r : null;
      return r?.slot === slot && r.row === row ? r : { slot, row };
    });
  }, []);

  // A changed text leaves the marked word and the ring behind.
  const { a: textA, b: textB } = texts;
  // biome-ignore lint/correctness/useExhaustiveDependencies: clear on any text change.
  useEffect(() => {
    setMarked(null);
    setRing(null);
  }, [textA, textB]);

  const sheetFor = useCallback(
    (slot: Slot): SheetMargin => {
      const text = texts[slot];
      const spec = specs[slot];
      const readout = readouts[slot];
      const rows = Math.max(spec.rows, layoutRows(text, spec.cols).length);
      const marks = fitMarks(
        sheetMarks(
          text,
          marksFor(readout, effectiveStack, readout.semantic ? restateAt : null),
          effectiveStack,
          ring?.slot === slot ? ring.row : null,
        ),
        rows,
      );
      const previewRow = focused?.slot === slot ? focused.row : null;
      const highlights = marked?.slot === slot ? { text, ranges: termRanges(text, marked.term) } : null;

      // A model lens from the Models panel wins in the workbench.
      if (model.active && !letterView) {
        return { marks, lens: model.lens, lensRow: -1, planes: model.planes[slot], highlights };
      }
      const pageOn = letterView ? effectiveStack === "changes" && showChanges : onPage;
      const { lens, lensRow } = stackLens(effectiveStack, pageOn, previewRow);
      let planes: Readonly<Record<string, A4Plane>> | undefined;
      if (effectiveStack === "changes" && lens !== "ink") {
        const changed = readout.rows.filter((r) => r.changed).map((r) => r.row);
        planes = { [CHANGES_PLANE]: { text, values: changesPlane(text, changed, spec), label: "Changes" } };
      }
      return { marks, lens, lensRow, planes, highlights };
    },
    [texts, specs, readouts, effectiveStack, restateAt, ring, focused, marked, model, letterView, showChanges, onPage],
  );

  const sheets = useMemo(() => ({ a: sheetFor("a"), b: sheetFor("b") }), [sheetFor]);

  return {
    stack,
    setStack,
    markers,
    setMarkers,
    onPage,
    setOnPage,
    effectiveStack,
    marksMode,
    readouts,
    referenceKind: (slot: Slot): ReferenceKind => referenceOf(slot)?.kind ?? null,
    sheets,
    /** The lens the legend names while a stack is shown on the page (null for Changes, or none shown). */
    legendLens: !letterView && onPage ? STACK_LENS[stack] : null,
    card,
    openCard,
    closeCard,
    closeSoon,
    keepOpen,
    ringRow,
    marked,
    toggleMark(slot: Slot, term: string) {
      setMarked((m) => (m?.slot === slot && m.term === term ? null : { slot, term }));
    },
  };
}
