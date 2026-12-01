"use client";

/**
 * The line focus in the Workbench (line-focus spec): which line is in focus,
 * from the pointer (after the hover pause) or from the keys (following the
 * caret), the foci each sheet lifts, and where the caption goes. The row card
 * is the focused line's caption; useMarginMarks keeps the page card.
 */

import { type RefObject, useCallback, useEffect, useMemo, useState } from "react";
import type { PageReadout } from "@/lib/analysis";
import { layoutRows, type PageSpec, type VisualRow } from "@/lib/page";
import type { A4Bounds, A4Focus, A4MarkDetail } from "@/lib/render";
import type { Slot } from "@/lib/workspace";
import type { A4SheetHandle } from "../A4Sheet";
import {
  blockRows,
  type FocusAction,
  fociFor,
  HOVER_IDLE,
  type HoverEvent,
  hasText,
  hoverDeadline,
  hoverStep,
  type LineFocus,
  nextRow,
  type RowTarget,
  shownRow,
} from "./line-focus";

export interface LineFocusInput {
  readonly texts: Readonly<Record<Slot, string>>;
  readonly specs: Readonly<Record<Slot, PageSpec>>;
  readonly readouts: Readonly<Record<Slot, PageReadout>>;
  readonly compare: boolean;
  /** Similarity at which a line restates another, per sheet, while its model readings are current. */
  readonly restateAt: Readonly<Record<Slot, number | null>>;
  /** Whether hovering a mark brings its line up (not with the markers hidden). */
  readonly hover: boolean;
  /** The sheet the keys act on. */
  readonly active: Slot;
  readonly handles: Readonly<Record<Slot, RefObject<A4SheetHandle | null>>>;
}

/** Where the caption goes: the strip's box, and which side of it. */
interface Caption extends RowTarget {
  readonly bounds: A4Bounds;
  readonly place: "below" | "above";
}

type Foci = { readonly text: string; readonly foci: readonly A4Focus[] } | null;

/** The row holding a text offset. */
function rowAt(rows: readonly VisualRow[], offset: number): number {
  const i = rows.findIndex((r) => offset >= r.start && offset <= r.end);
  return i < 0 ? Math.max(0, rows.length - 1) : i;
}

export function useLineFocus(input: LineFocusInput) {
  const { texts, specs, readouts, compare, restateAt, hover: hoverOn, active, handles } = input;
  const rowsA = useMemo(() => layoutRows(texts.a, specs.a.cols), [texts.a, specs.a.cols]);
  const rowsB = useMemo(() => layoutRows(texts.b, specs.b.cols), [texts.b, specs.b.cols]);
  const rows: Record<Slot, readonly VisualRow[]> = useMemo(() => ({ a: rowsA, b: rowsB }), [rowsA, rowsB]);

  // The pointer's focus, after the hover pause.
  const [hover, setHover] = useState(HOVER_IDLE);
  const hoverEvent = useCallback((e: HoverEvent) => setHover((h) => hoverStep(h, e, performance.now())), []);
  useEffect(() => {
    const at = hoverDeadline(hover);
    if (at === null) return;
    const id = setTimeout(() => hoverEvent({ type: "tick" }), Math.max(0, at - performance.now()));
    return () => clearTimeout(id);
  }, [hover, hoverEvent]);

  // The keys' focus: the caret's row on a sheet, and whether it's widened to its block.
  const [keys, setKeys] = useState<RowTarget | null>(null);
  const [block, setBlock] = useState(false);

  const caretRow = useCallback(
    (slot: Slot): number | null => {
      const offset = handles[slot].current?.caretOffset();
      return offset === null || offset === undefined ? null : rowAt(rows[slot], offset);
    },
    [handles, rows],
  );

  // While the keys hold the focus, it follows the caret, however the caret moves.
  const keysSlot = keys?.slot ?? null;
  useEffect(() => {
    if (keysSlot === null) return;
    const follow = () => {
      // After the sheet has moved the caret.
      requestAnimationFrame(() => {
        const row = caretRow(keysSlot);
        if (row === null) return;
        setKeys((k) => (k && k.slot === keysSlot && k.row !== row ? { slot: keysSlot, row } : k));
      });
    };
    const events = ["keyup", "pointerup", "input"] as const;
    for (const type of events) window.addEventListener(type, follow, true);
    return () => {
      for (const type of events) window.removeEventListener(type, follow, true);
    };
  }, [keysSlot, caretRow]);

  // What's in focus: the pointer's line while it's up, otherwise the keys'; nothing on a blank row.
  const shown: RowTarget | null = shownRow(hover, keys);
  const focus: LineFocus | null = useMemo(() => {
    if (!shown || !hasText(rows[shown.slot], shown.row)) return null;
    const widened = block && !hover.up ? blockRows(rows[shown.slot], shown.row) : null;
    return { slot: shown.slot, row: shown.row, block: widened };
  }, [shown, rows, block, hover.up]);

  // Each sheet's foci, the same object while they don't change.
  const focusKey = focus ? `${focus.slot}:${focus.row}:${focus.block?.join("-") ?? ""}` : "";
  const { a: textA, b: textB } = texts;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `focus` is keyed by focusKey.
  const foci: Record<Slot, Foci> = useMemo(() => {
    const sheets = { a: { text: textA, readout: readouts.a }, b: { text: textB, readout: readouts.b } };
    const by = fociFor(focus, sheets, { compare, restateAt });
    const one = (slot: Slot): Foci => (by[slot].length ? { text: sheets[slot].text, foci: by[slot] } : null);
    return { a: one("a"), b: one("b") };
  }, [focusKey, textA, textB, readouts, compare, restateAt]);

  // The settled primary strip, from the sheets' a4-strip events.
  const [strip, setStrip] = useState<{ slot: Slot; bounds: A4Bounds } | null>(null);
  const onStrip = useCallback((slot: Slot, bounds: A4Bounds | null) => {
    setStrip((s) => {
      if (bounds) return { slot, bounds };
      return s?.slot === slot ? null : s;
    });
  }, []);

  const caption: Caption | null = useMemo(() => {
    if (!focus || !strip || strip.slot !== focus.slot) return null;
    const mark = handles[focus.slot].current?.markBounds(focus.block?.[0] ?? focus.row);
    // On the side of the strip away from its slot, so the slot and the faces joining them stay in view.
    const place = mark && strip.bounds.top > mark.top ? "below" : "above";
    return { slot: focus.slot, row: focus.row, bounds: strip.bounds, place };
  }, [focus, strip, handles]);

  /** Put the caret on `row` of sheet `slot`, at the caret's column where the row is long enough; the keys take the focus there. */
  const moveTo = useCallback(
    (slot: Slot, row: number) => {
      const target = rows[slot][row];
      const handle = handles[slot].current;
      if (!target || !handle) return;
      const offset = handle.caretOffset();
      const from = offset === null ? null : rows[slot][rowAt(rows[slot], offset)];
      const col = from && offset !== null ? offset - from.start : 0;
      const at = target.start + Math.min(col, target.end - target.start);
      handle.select(at, at);
      setHover(HOVER_IDLE);
      setKeys({ slot, row });
    },
    [rows, handles],
  );

  const leave = useCallback(() => {
    setKeys(null);
    setBlock(false);
    setHover(HOVER_IDLE);
  }, []);

  /** Ctrl+.: bring the caret's line into focus, or leave it when it's the line in focus. */
  const toggle = useCallback(() => {
    const row = caretRow(active);
    if (row === null) return;
    if (focus && focus.slot === active && focus.row === row) {
      leave();
      return;
    }
    setHover(HOVER_IDLE);
    setBlock(false);
    setKeys({ slot: active, row });
  }, [active, caretRow, focus, leave]);

  const act = useCallback(
    (action: Exclude<FocusAction, "toggle" | "prefix" | "cancel">) => {
      if (action === "leave") {
        leave();
        return;
      }
      if (!focus) return;
      if (action === "block") {
        if (!hover.up) setBlock((b) => !b);
        return;
      }
      const { slot, row } = focus;
      const count = rows[slot].length;
      const finding = (r: number) => (readouts[slot].rows[r]?.findings.length ?? 0) > 0;
      const text = (r: number) => hasText(rows[slot], r);
      let to: number | null = null;
      if (action === "next") to = nextRow(count, row, 1, text);
      else if (action === "previous") to = nextRow(count, row, -1, text);
      else if (action === "next-finding") to = nextRow(count, row, 1, finding);
      else to = nextRow(count, row, -1, finding);
      setBlock(false);
      moveTo(slot, to ?? row);
    },
    [focus, hover.up, rows, readouts, moveTo, leave],
  );

  // Hovering: a row with text brings it up after the pause; anything else is leaving the marks.
  const onMark = useCallback(
    (slot: Slot, detail: A4MarkDetail) => {
      const row = detail.target === "row" ? detail.row : null;
      const ok = hoverOn && row !== null && hasText(rows[slot], row);
      hoverEvent({ type: "mark", target: ok && row !== null ? { slot, row } : null });
    },
    [hoverOn, rows, hoverEvent],
  );

  // Hidden markers bring nothing up from hovering.
  useEffect(() => {
    if (!hoverOn) setHover(HOVER_IDLE);
  }, [hoverOn]);

  return {
    focus,
    foci,
    caption,
    onMark,
    onStrip,
    captionEnter: () => hoverEvent({ type: "caption", inside: true }),
    captionLeave: () => hoverEvent({ type: "caption", inside: false }),
    /** Go to row `row` on the focused line's sheet. */
    goTo(row: number) {
      if (!focus) return;
      if (hover.up) hoverEvent({ type: "goto", target: { slot: focus.slot, row } });
      else moveTo(focus.slot, row);
    },
    toggle,
    act,
    leave,
  };
}
