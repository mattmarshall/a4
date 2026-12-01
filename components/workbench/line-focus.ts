/**
 * The line focus in the Workbench (line-focus spec), as pure functions so
 * Node tests them:
 * - the hover pause: when the pointer has rested on a mark long enough to
 *   bring its line up, and when leaving lets it drop;
 * - the line related to a focused one, on its own sheet or the other;
 * - the block around a row, and the next row with text or with a finding;
 * - the keys, mapped to what they do;
 * - the foci each sheet is handed.
 */

import { lineMatches, type PageReadout } from "../../lib/analysis/index.ts";
import type { VisualRow } from "../../lib/page/index.ts";
import type { A4Focus } from "../../lib/render/index.ts";
import type { Slot } from "../../lib/workspace/index.ts";

/** The hover pause, in ms: to bring a line up, to switch to another while one is up, and to let it drop. */
export const PAUSE = { rise: 200, switch: 100, grace: 150 } as const;

export interface RowTarget {
  readonly slot: Slot;
  readonly row: number;
}

const same = (a: RowTarget | null, b: RowTarget | null) => a?.slot === b?.slot && a?.row === b?.row;

/** Which row's line the pointer has up, which it's resting on, and when a focus left behind drops. */
export interface HoverState {
  readonly up: RowTarget | null;
  readonly pending: { readonly target: RowTarget; readonly at: number } | null;
  readonly leaving: number | null;
}

export const HOVER_IDLE: HoverState = { up: null, pending: null, leaving: null };

export type HoverEvent =
  /** The pointer reached a row's mark (`target`), or left the marks (null). */
  | { readonly type: "mark"; readonly target: RowTarget | null }
  /** The pointer entered (or left) the caption. */
  | { readonly type: "caption"; readonly inside: boolean }
  /** Go to row: bring `target` up at once. */
  | { readonly type: "goto"; readonly target: RowTarget }
  /** Time passed: a pause may have run out. */
  | { readonly type: "tick" }
  | { readonly type: "reset" };

export function hoverStep(s: HoverState, e: HoverEvent, now: number): HoverState {
  switch (e.type) {
    case "mark": {
      if (!e.target) return { up: s.up, pending: null, leaving: s.up ? (s.leaving ?? now + PAUSE.grace) : null };
      if (same(e.target, s.up)) return { up: s.up, pending: null, leaving: null };
      if (s.pending && same(s.pending.target, e.target)) return { ...s, leaving: null };
      return { up: s.up, pending: { target: e.target, at: now + (s.up ? PAUSE.switch : PAUSE.rise) }, leaving: null };
    }
    case "caption":
      if (e.inside) return { ...s, leaving: null };
      return { ...s, leaving: s.up ? now + PAUSE.grace : null };
    case "goto":
      return { up: e.target, pending: null, leaving: s.leaving };
    case "tick": {
      let { up, pending, leaving } = s;
      if (pending && now >= pending.at) {
        up = pending.target;
        pending = null;
        leaving = null;
      }
      if (leaving !== null && now >= leaving) {
        up = null;
        leaving = null;
      }
      return up === s.up && pending === s.pending && leaving === s.leaving ? s : { up, pending, leaving };
    }
    case "reset":
      return HOVER_IDLE;
  }
}

/** The row shown in focus: the pointer's while it has one up, otherwise the keys' (the caret's row). */
export function shownRow(hover: HoverState, keys: RowTarget | null): RowTarget | null {
  return hover.up ?? keys;
}

/** When the next pause runs out (ms), or null when none is running. */
export function hoverDeadline(s: HoverState): number | null {
  const times = [s.pending?.at, s.leaving].filter((t): t is number => typeof t === "number");
  return times.length ? Math.min(...times) : null;
}

/** Whether a row holds text. */
export const hasText = (rows: readonly VisualRow[], row: number) => (rows[row]?.ink ?? 0) > 0;

/** The next row from `from` in direction `dir` (1 or -1) that `ok` accepts, or null at the end. */
export function nextRow(count: number, from: number, dir: 1 | -1, ok: (row: number) => boolean): number | null {
  for (let r = from + dir; r >= 0 && r < count; r += dir) if (ok(r)) return r;
  return null;
}

/** The run of rows with text around `row`, between blank rows; null on a blank row. */
export function blockRows(rows: readonly VisualRow[], row: number): [number, number] | null {
  if (!hasText(rows, row)) return null;
  let first = row;
  let last = row;
  while (hasText(rows, first - 1)) first--;
  while (hasText(rows, last + 1)) last++;
  return [first, last];
}

/** The line a row's line duplicates, or else restates (at `restateAt` or closer), on the same sheet. */
export function relatedRow(readout: PageReadout, row: number, restateAt: number | null): number | null {
  const r = readout.rows[row];
  if (!r) return null;
  if (r.duplicateOf !== null) return r.duplicateOf;
  if (restateAt !== null && r.closest && r.closest.similarity >= restateAt) return r.closest.row;
  return null;
}

/** In Compare, the first row of the line on the other sheet that a row's line matches, or null. */
export function matchedRow(
  from: { readonly text: string; readonly readout: PageReadout },
  to: { readonly text: string; readonly readout: PageReadout },
  row: number,
): number | null {
  const reading = from.readout.rows[row];
  if (!reading) return null;
  const m = lineMatches(to.text.split("\n"), from.text.split("\n"))[reading.line];
  if (m === null || m === undefined) return null;
  return to.readout.rows.find((r) => r.line === m && !r.continuation)?.row ?? null;
}

/** What a key does to the line focus. */
export type FocusAction =
  | "toggle"
  | "next"
  | "previous"
  | "next-finding"
  | "previous-finding"
  | "prefix"
  | "block"
  | "leave"
  /** A key after Alt+G that isn't N or P: the prefix ends, and the key does what it would. */
  | "cancel";

export interface KeyLike {
  readonly key: string;
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

/**
 * The focus action for a key, by its physical key (`code`), so a Mac's Option
 * layer doesn't change it. Ctrl+. always acts; the rest only while a line is
 * in focus, so the Alt keys type as usual otherwise.
 */
export function focusKey(
  e: KeyLike,
  state: { readonly focused: boolean; readonly prefix: boolean },
): FocusAction | null {
  const ctrlOnly = e.ctrlKey && !e.altKey && !e.metaKey;
  const altOnly = e.altKey && !e.ctrlKey && !e.metaKey;
  if (ctrlOnly && !e.shiftKey && (e.key === "." || e.code === "Period")) return "toggle";
  if (!state.focused) return null;
  if (state.prefix) {
    // Modifier keys on their own don't end the prefix.
    if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return null;
    const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
    if (plain && e.code === "KeyN") return "next-finding";
    if (plain && e.code === "KeyP") return "previous-finding";
    return "cancel";
  }
  if (e.key === "Escape" || (ctrlOnly && e.code === "KeyG")) return "leave";
  if (altOnly && e.code === "KeyN") return "next";
  if (altOnly && e.code === "KeyP") return "previous";
  if (altOnly && e.code === "KeyG") return "prefix";
  if (altOnly && e.code === "KeyH") return "block";
  return null;
}

/** The line in focus: its sheet, its row, and the block it's widened to. */
export interface LineFocus extends RowTarget {
  readonly block: readonly [number, number] | null;
}

/** Each sheet's foci for a focus: the line (or its block), its related line, and in Compare the match on the other sheet. */
export function fociFor(
  focus: LineFocus | null,
  sheets: Readonly<Record<Slot, { readonly text: string; readonly readout: PageReadout }>>,
  options: { readonly compare: boolean; readonly restateAt: Readonly<Record<Slot, number | null>> },
): Record<Slot, readonly A4Focus[]> {
  const out: Record<Slot, A4Focus[]> = { a: [], b: [] };
  if (!focus) return out;
  const own = sheets[focus.slot];
  out[focus.slot].push({ rows: focus.block ?? [focus.row, focus.row], emphasis: "primary" });
  if (!focus.block) {
    const related = relatedRow(own.readout, focus.row, options.restateAt[focus.slot]);
    if (related !== null && related !== focus.row)
      out[focus.slot].push({ rows: [related, related], emphasis: "related" });
  }
  if (options.compare) {
    const other: Slot = focus.slot === "a" ? "b" : "a";
    const match = matchedRow(own, sheets[other], focus.row);
    if (match !== null) out[other].push({ rows: [match, match], emphasis: "related" });
  }
  return out;
}
