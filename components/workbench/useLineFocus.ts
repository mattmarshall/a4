"use client";

/**
 * The line focus in the Workbench (line-focus spec): which one line in the
 * scene is in focus, from the pointer (by its intent) or from the keys
 * (following the caret), and moving it by scrolling the lens. The machine
 * that reads the pointer runs in a ref, so pointer moves re-render nothing
 * until the line in focus changes.
 */

import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PageReadout } from "@/lib/analysis";
import { layoutRows, type PageSpec, type VisualRow } from "@/lib/page";
import type { A4MarkDetail } from "@/lib/render";
import type { Slot } from "@/lib/workspace";
import type { A4SheetHandle } from "../A4Sheet";
import {
  type FocusAction,
  hasText,
  INTENT_IDLE,
  type IntentEvent,
  intentDeadline,
  intentStep,
  nextRow,
  type PointerOver,
  type RowTarget,
  shownRow,
} from "./line-focus";

export interface LineFocusInput {
  readonly texts: Readonly<Record<Slot, string>>;
  readonly specs: Readonly<Record<Slot, PageSpec>>;
  readonly readouts: Readonly<Record<Slot, PageReadout>>;
  /** Whether the pointer can bring a line up (not with the markers hidden). */
  readonly hover: boolean;
  /** The sheet the keys act on. */
  readonly active: Slot;
  readonly handles: Readonly<Record<Slot, RefObject<A4SheetHandle | null>>>;
}

/** The row holding a text offset. */
function rowAt(rows: readonly VisualRow[], offset: number): number {
  const i = rows.findIndex((r) => offset >= r.start && offset <= r.end);
  return i < 0 ? Math.max(0, rows.length - 1) : i;
}

const same = (a: RowTarget | null, b: RowTarget | null) => a?.slot === b?.slot && a?.row === b?.row;

/** The mark the pointer is on: where it came in (y, CSS px), from which way, and the row's height on screen. */
interface OnMark {
  readonly target: RowTarget;
  readonly y0: number;
  readonly direction: -1 | 0 | 1;
  readonly rowPx: number;
}

export function useLineFocus(input: LineFocusInput) {
  const { texts, specs, readouts, hover: hoverOn, active, handles } = input;
  const rowsA = useMemo(() => layoutRows(texts.a, specs.a.cols), [texts.a, specs.a.cols]);
  const rowsB = useMemo(() => layoutRows(texts.b, specs.b.cols), [texts.b, specs.b.cols]);
  const rows: Record<Slot, readonly VisualRow[]> = useMemo(() => ({ a: rowsA, b: rowsB }), [rowsA, rowsB]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  // The pointer's intent, and the line it has up (the only part React sees).
  const intent = useRef(INTENT_IDLE);
  const [pointerUp, setPointerUp] = useState<RowTarget | null>(null);
  const upRef = useRef<RowTarget | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const onMarkRef = useRef<OnMark | null>(null);
  const onLens = useRef(false);
  const timer = useRef<{ kind: "frame" | "timeout"; id: number } | null>(null);

  /** What the pointer is over now, for the intent machine. */
  const over = useCallback((): PointerOver => {
    if (onLens.current) return { kind: "lens" };
    const m = onMarkRef.current;
    if (!m) return { kind: "away" };
    const y = pointer.current?.y ?? m.y0;
    let fraction = 0.5;
    if (m.direction > 0) fraction = (y - m.y0) / m.rowPx;
    else if (m.direction < 0) fraction = 1 - (m.y0 - y) / m.rowPx;
    fraction = Math.min(1, Math.max(0, fraction));
    return { kind: "mark", target: m.target, fraction, text: hasText(rowsRef.current[m.target.slot], m.target.row) };
  }, []);

  const run = useCallback((e: IntentEvent) => {
    const now = performance.now();
    const next = intentStep(intent.current, e, now);
    intent.current = next;
    if (!same(upRef.current, next.up)) {
      upRef.current = next.up;
      setPointerUp(next.up);
    }
    const t = timer.current;
    if (t) {
      if (t.kind === "frame") cancelAnimationFrame(t.id);
      else clearTimeout(t.id);
      timer.current = null;
    }
    const due = intentDeadline(next, now);
    if (due === null) return;
    // Watching ticks every frame (the pointer's speed decays when it stops); leaving waits for its drop.
    if (next.phase === "watching") {
      timer.current = { kind: "frame", id: requestAnimationFrame(() => run({ type: "tick" })) };
    } else {
      timer.current = { kind: "timeout", id: window.setTimeout(() => run({ type: "tick" }), Math.max(0, due - now)) };
    }
  }, []);

  // Pointer samples for the pointer's speed, while hovering can bring a line up.
  useEffect(() => {
    if (!hoverOn) {
      onMarkRef.current = null;
      run({ type: "reset" });
      return;
    }
    const move = (e: PointerEvent) => {
      pointer.current = { x: e.clientX, y: e.clientY };
      run({ type: "pointer", x: e.clientX, y: e.clientY, over: over() });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [hoverOn, run, over]);

  useEffect(
    () => () => {
      const t = timer.current;
      if (t?.kind === "frame") cancelAnimationFrame(t.id);
      else if (t) clearTimeout(t.id);
    },
    [],
  );

  /** The pointer reached a row's mark on sheet `slot`, or left the marks. */
  const onMark = useCallback(
    (slot: Slot, detail: A4MarkDetail) => {
      if (!hoverOn || detail.target !== "row" || detail.row === null) {
        onMarkRef.current = null;
        run({ type: "over", over: over() });
        return;
      }
      const row = detail.row;
      const prev = onMarkRef.current;
      const direction: -1 | 0 | 1 =
        prev && prev.target.slot === slot ? (Math.sign(row - prev.target.row) as -1 | 0 | 1) : 0;
      const box = handles[slot].current?.markBounds(row) ?? detail.bounds;
      const y = pointer.current?.y ?? (detail.bounds ? detail.bounds.top + detail.bounds.height / 2 : 0);
      onMarkRef.current = { target: { slot, row }, y0: y, direction, rowPx: Math.max(4, box?.height ?? 12) };
      run({ type: "over", over: over() });
    },
    [hoverOn, handles, run, over],
  );

  const lensEnter = useCallback(() => {
    onLens.current = true;
    run({ type: "over", over: over() });
  }, [run, over]);
  const lensLeave = useCallback(() => {
    onLens.current = false;
    run({ type: "over", over: over() });
  }, [run, over]);

  // The keys' focus: the caret's row on a sheet.
  const [keys, setKeys] = useState<RowTarget | null>(null);
  /** The caret's row when the keys last looked, so only a real move of the caret moves the focus. */
  const lastCaret = useRef<RowTarget | null>(null);

  const caretRow = useCallback(
    (slot: Slot): number | null => {
      const offset = handles[slot].current?.caretOffset();
      return offset === null || offset === undefined ? null : rowAt(rows[slot], offset);
    },
    [handles, rows],
  );

  // While the keys hold the focus, it follows the caret when the caret moves, however it moves.
  const keysSlot = keys?.slot ?? null;
  useEffect(() => {
    if (keysSlot === null) return;
    const follow = () => {
      // After the sheet has moved the caret.
      requestAnimationFrame(() => {
        const row = caretRow(keysSlot);
        if (row === null) return;
        const caret = { slot: keysSlot, row };
        if (same(caret, lastCaret.current)) return;
        lastCaret.current = caret;
        setKeys((k) => (k && k.slot === keysSlot && k.row !== row ? caret : k));
      });
    };
    const events = ["keyup", "pointerup", "input"] as const;
    for (const type of events) window.addEventListener(type, follow, true);
    return () => {
      for (const type of events) window.removeEventListener(type, follow, true);
    };
  }, [keysSlot, caretRow]);

  // What's in focus: the pointer's line while it has one up, otherwise the keys'; nothing on a blank row.
  const shown = shownRow({ ...INTENT_IDLE, up: pointerUp }, keys);
  const shownSlot = shown?.slot ?? null;
  const shownIndex = shown?.row ?? null;
  const focus: RowTarget | null = useMemo(() => {
    if (shownSlot === null || shownIndex === null || !hasText(rows[shownSlot], shownIndex)) return null;
    return { slot: shownSlot, row: shownIndex };
  }, [shownSlot, shownIndex, rows]);

  /** Put the caret on `row` of sheet `slot` at column `col`, or at the caret's column; the keys take the focus there. */
  const moveTo = useCallback(
    (slot: Slot, row: number, col?: number) => {
      const target = rows[slot][row];
      const handle = handles[slot].current;
      if (!target || !handle) return;
      let at = col;
      if (at === undefined) {
        const offset = handle.caretOffset();
        const from = offset === null ? null : rows[slot][rowAt(rows[slot], offset)];
        at = from && offset !== null ? offset - from.start : 0;
      }
      const offset = target.start + Math.min(Math.max(0, at), target.end - target.start);
      handle.select(offset, offset);
      lastCaret.current = { slot, row };
      run({ type: "reset" });
      setKeys({ slot, row });
    },
    [rows, handles, run],
  );

  const leave = useCallback(() => {
    setKeys(null);
    run({ type: "reset" });
  }, [run]);

  /** Ctrl+.: bring the caret's line into focus, or leave it when it's the line in focus. */
  const toggle = useCallback(() => {
    const row = caretRow(active);
    if (row === null) return;
    if (focus && focus.slot === active && focus.row === row) {
      leave();
      return;
    }
    lastCaret.current = { slot: active, row };
    run({ type: "reset" });
    setKeys({ slot: active, row });
  }, [active, caretRow, focus, leave, run]);

  const act = useCallback(
    (action: Exclude<FocusAction, "toggle" | "prefix" | "cancel">) => {
      if (action === "leave") {
        leave();
        return;
      }
      if (!focus) return;
      // From the row in focus, which scrolling may have moved away from the caret.
      const { slot, row } = focus;
      const count = rows[slot].length;
      const finding = (r: number) => (readouts[slot].rows[r]?.findings.length ?? 0) > 0;
      const text = (r: number) => hasText(rows[slot], r);
      let to: number | null = null;
      if (action === "next") to = nextRow(count, row, 1, text);
      else if (action === "previous") to = nextRow(count, row, -1, text);
      else if (action === "next-finding") to = nextRow(count, row, 1, finding);
      else to = nextRow(count, row, -1, finding);
      moveTo(slot, to ?? row);
    },
    [focus, rows, readouts, moveTo, leave],
  );

  /** Move the focus to `row` on its sheet without moving the caret (scrolling the lens, or Go to row from the pointer). */
  const scrollTo = useCallback(
    (row: number) => {
      if (!focus || row === focus.row) return;
      if (intent.current.up) run({ type: "goto", target: { slot: focus.slot, row } });
      else setKeys({ slot: focus.slot, row });
    },
    [focus, run],
  );

  return {
    focus,
    /** Each sheet's rows, as the focus lays them out. */
    rows,
    onMark,
    lensEnter,
    lensLeave,
    /** Go to row `row` on the focused line's sheet: the caret moves there when the keys hold the focus. */
    goTo(row: number) {
      if (!focus) return;
      if (intent.current.up) run({ type: "goto", target: { slot: focus.slot, row } });
      else moveTo(focus.slot, row);
    },
    scrollTo,
    /** A press on a line in the lens: the caret goes to that row and column, and the keys hold the focus. */
    press(row: number, col: number) {
      if (focus) moveTo(focus.slot, row, col);
    },
    toggle,
    act,
    leave,
  };
}
