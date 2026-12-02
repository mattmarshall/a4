/**
 * The line focus in the Workbench (line-focus spec), as pure functions so
 * Node tests them:
 * - the pointer's intent: when slowing on a mark brings its line up, how the
 *   focus follows the pointer once it's up, and when leaving lets it drop;
 * - scrolling the lens: wheel notches against continuous scrolling, the pull
 *   past the ends, and where scrolling settles;
 * - the next row with text or with a finding;
 * - the keys, mapped to what they do.
 */

import type { VisualRow } from "../../lib/page/index.ts";
import type { Slot } from "../../lib/workspace/index.ts";

/**
 * The pointer's intent, in px/ms, ms, and rows: slower than `calm` for `hold`
 * brings a line up; once up, a mark takes over `hysteresis` of a row past the
 * focused row's edge; the focus drops `grace` after the pointer leaves, and
 * for `warm` after that a mark comes up at once. The pointer's speed is a
 * moving average over `smoothing`, decaying the same way once no sample has
 * come for `idle`.
 */
export const INTENT = {
  calm: 0.35,
  hold: 70,
  hysteresis: 0.22,
  grace: 240,
  warm: 700,
  smoothing: 35,
  idle: 40,
} as const;

export interface RowTarget {
  readonly slot: Slot;
  readonly row: number;
}

/** What the pointer is over: a row's mark (how far down that row, 0 to 1, and whether it holds text), the lens, or neither. */
export type PointerOver =
  | { readonly kind: "mark"; readonly target: RowTarget; readonly fraction: number; readonly text: boolean }
  | { readonly kind: "lens" }
  | { readonly kind: "away" };

export interface IntentState {
  readonly phase: "resting" | "watching" | "focused" | "leaving";
  /** The line the pointer has up, while focused or leaving. */
  readonly up: RowTarget | null;
  readonly over: PointerOver;
  /** The pointer's speed in px/ms at `sample.t`, and its last sample. */
  readonly speed: number;
  readonly sample: { readonly x: number; readonly y: number; readonly t: number } | null;
  /** Since when the pointer has been calm on a mark with text, or null. */
  readonly calmSince: number | null;
  /** When leaving drops the focus. */
  readonly leaveAt: number | null;
  /** When the pointer's focus last dropped. */
  readonly droppedAt: number;
}

export const INTENT_IDLE: IntentState = {
  phase: "resting",
  up: null,
  over: { kind: "away" },
  speed: 0,
  sample: null,
  calmSince: null,
  leaveAt: null,
  droppedAt: Number.NEGATIVE_INFINITY,
};

export type IntentEvent =
  /** The pointer moved to (x, y) in CSS px, over `over`. */
  | { readonly type: "pointer"; readonly x: number; readonly y: number; readonly over: PointerOver }
  /** What's under the pointer changed without it moving (a mark appeared under it, or the lens did). */
  | { readonly type: "over"; readonly over: PointerOver }
  /** Time passed. */
  | { readonly type: "tick" }
  /** Bring `target` up at once (Go to row, or scrolling), while the pointer has a line up. */
  | { readonly type: "goto"; readonly target: RowTarget }
  /** The keys took the focus: the pointer has nothing up. */
  | { readonly type: "reset" };

const same = (a: RowTarget | null, b: RowTarget | null) => a?.slot === b?.slot && a?.row === b?.row;

/** The pointer's speed at `now`: its average, decaying once no sample has come for `INTENT.idle`. */
function speedAt(s: IntentState, now: number): number {
  if (!s.sample) return 0;
  const still = now - s.sample.t - INTENT.idle;
  return still > 0 ? s.speed * Math.exp(-still / INTENT.smoothing) : s.speed;
}

/** The row a mark under the pointer gives, with the line `up` already up: the hysteresis keeps it near its edges, and a blank row keeps it. */
function picked(up: RowTarget, over: Extract<PointerOver, { kind: "mark" }>): RowTarget {
  if (over.target.slot === up.slot) {
    const along = over.target.row + over.fraction - (up.row + 0.5);
    if (Math.abs(along) < 0.5 + INTENT.hysteresis) return up;
  }
  return over.text ? over.target : up;
}

function focusOn(s: IntentState, target: RowTarget, over: PointerOver): IntentState {
  return { ...s, phase: "focused", up: target, over, calmSince: null, leaveAt: null };
}

export function intentStep(s: IntentState, e: IntentEvent, now: number): IntentState {
  if (e.type === "reset") return { ...INTENT_IDLE, over: s.over, speed: s.speed, sample: s.sample };
  if (e.type === "goto") return s.up ? focusOn(s, e.target, s.over) : s;

  let next = s;
  if (e.type === "pointer") {
    let speed = 0;
    if (s.sample) {
      const dt = Math.max(1, now - s.sample.t);
      const instant = Math.hypot(e.x - s.sample.x, e.y - s.sample.y) / dt;
      const from = speedAt(s, now);
      speed = from + (instant - from) * (1 - Math.exp(-dt / INTENT.smoothing));
    }
    next = { ...s, speed, sample: { x: e.x, y: e.y, t: now }, over: e.over };
  } else if (e.type === "over") {
    next = { ...s, over: e.over };
  }
  const over = next.over;
  const onText = over.kind === "mark" && over.text;

  switch (next.phase) {
    case "resting":
    case "watching": {
      if (!onText)
        return next.phase === "resting" && !next.calmSince ? next : { ...next, phase: "resting", calmSince: null };
      if (now - next.droppedAt < INTENT.warm) return focusOn(next, over.target, over);
      const calm = speedAt(next, now) < INTENT.calm;
      const calmSince = calm ? (next.calmSince ?? now) : null;
      if (calmSince !== null && now - calmSince >= INTENT.hold) return focusOn(next, over.target, over);
      return { ...next, phase: "watching", calmSince };
    }
    case "focused":
    case "leaving": {
      const up = next.up;
      if (!up) return { ...next, phase: "resting" };
      if (over.kind === "mark") {
        const target = picked(up, over);
        return same(target, up) && next.phase === "focused" ? next : focusOn(next, target, over);
      }
      if (over.kind === "lens") return next.phase === "focused" ? next : { ...next, phase: "focused", leaveAt: null };
      const leaveAt = next.leaveAt ?? now + INTENT.grace;
      if (now >= leaveAt)
        return { ...next, phase: "resting", up: null, leaveAt: null, calmSince: null, droppedAt: now };
      return next.phase === "leaving" && next.leaveAt === leaveAt ? next : { ...next, phase: "leaving", leaveAt };
    }
  }
}

/** When the machine next needs a tick (ms), or null: every frame while watching, at the drop while leaving. */
export function intentDeadline(s: IntentState, now: number): number | null {
  if (s.phase === "watching") return now + 16;
  if (s.phase === "leaving") return s.leaveAt;
  return null;
}

/** The row shown in focus: the pointer's while it has one up, otherwise the keys'. */
export function shownRow(intent: IntentState, keys: RowTarget | null): RowTarget | null {
  return intent.up ?? keys;
}

/**
 * Scrolling the lens, in rows: continuous scrolling moves a row per `pitch`
 * of travel and settles `settle` ms after it stops; past the first or last row
 * with text it moves at `past`, up to `limit` rows beyond; a gesture of less
 * than `nudge` rows steps a row; a delta of `notch` px or more (whole px), or
 * any delta in lines or pages, is a wheel notch.
 */
export const WHEEL = { settle: 140, past: 0.3, limit: 0.8, nudge: 0.5, notch: 50 } as const;

export interface WheelLike {
  readonly deltaY: number;
  readonly deltaMode: number;
  readonly ctrlKey: boolean;
}

/** A continuous scroll in progress: where it is (rows), where it started, which way it last moved, and when. */
export interface WheelState {
  readonly position: number;
  readonly start: number;
  readonly direction: 1 | -1;
  readonly at: number;
}

export interface WheelRows {
  /** The row in focus, and how many rows there are. */
  readonly row: number;
  readonly count: number;
  readonly text: (row: number) => boolean;
  /** The lens's row pitch, CSS px. */
  readonly pitch: number;
}

/** Whether a wheel event is a notch (a mouse wheel's click) rather than continuous scrolling. */
export function isNotch(e: WheelLike): boolean {
  return e.deltaMode !== 0 || (Math.abs(e.deltaY) >= WHEEL.notch && Number.isInteger(e.deltaY));
}

/** The first and last rows with text, or null when none has text. */
function textBounds(rows: WheelRows): [number, number] | null {
  let first = -1;
  let last = -1;
  for (let r = 0; r < rows.count; r++) {
    if (!rows.text(r)) continue;
    if (first < 0) first = r;
    last = r;
  }
  return first < 0 ? null : [first, last];
}

export type WheelResult =
  /** Ctrl with the wheel zooms: leave the event alone. */
  | { readonly kind: "pass" }
  /** A notch: step the focus to `row`. */
  | { readonly kind: "step"; readonly row: number }
  /** Continuous: the scroll is now `state`, with `row` nearest the lens's center. */
  | { readonly kind: "scroll"; readonly state: WheelState; readonly row: number };

/**
 * One wheel event over the lens. `from` is the scroll in progress, or null to
 * start one at `position` (the lens's current scroll position, in rows).
 */
export function wheelStep(
  from: WheelState | null,
  e: WheelLike,
  rows: WheelRows,
  position: number,
  now: number,
): WheelResult | null {
  if (e.ctrlKey) return { kind: "pass" };
  const bounds = textBounds(rows);
  if (e.deltaY === 0 || !bounds) return null;
  const direction = e.deltaY > 0 ? 1 : -1;
  const [first, last] = bounds;
  if (isNotch(e)) return { kind: "step", row: nextRow(rows.count, rows.row, direction, rows.text) ?? rows.row };
  const at = from?.position ?? position;
  let delta = e.deltaY / rows.pitch;
  if ((at < first && delta < 0) || (at > last && delta > 0)) delta *= WHEEL.past;
  const moved = Math.min(last + WHEEL.limit, Math.max(first - WHEEL.limit, at + delta));
  const state = { position: moved, start: from?.start ?? position, direction, at: now } as const;
  return { kind: "scroll", state, row: Math.min(last, Math.max(first, Math.round(moved))) };
}

/** Where a scroll settles: the nearest row with text in the direction it moved, or the next one for a nudge. */
export function wheelSettle(s: WheelState, rows: WheelRows): number {
  const bounds = textBounds(rows);
  if (!bounds) return rows.row;
  const [first, last] = bounds;
  if (Math.abs(s.position - s.start) < WHEEL.nudge) {
    return nextRow(rows.count, rows.row, s.direction, rows.text) ?? rows.row;
  }
  let r = Math.min(last, Math.max(first, Math.round(s.position)));
  for (let k = r; k >= first && k <= last; k += s.direction) {
    if (rows.text(k)) return k;
  }
  while (!rows.text(r)) r -= s.direction;
  return r;
}

/** Whether a row holds text. */
export const hasText = (rows: readonly VisualRow[], row: number) => (rows[row]?.ink ?? 0) > 0;

/** The next row from `from` in direction `dir` (1 or -1) that `ok` accepts, or null at the end. */
export function nextRow(count: number, from: number, dir: 1 | -1, ok: (row: number) => boolean): number | null {
  for (let r = from + dir; r >= 0 && r < count; r += dir) if (ok(r)) return r;
  return null;
}

/** What a key does to the line focus. */
export type FocusAction =
  | "toggle"
  | "next"
  | "previous"
  | "next-finding"
  | "previous-finding"
  | "prefix"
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
  return null;
}
