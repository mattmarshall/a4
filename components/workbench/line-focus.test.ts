import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutRows, PRESETS } from "../../lib/page/index.ts";
import {
  focusKey,
  INTENT,
  INTENT_IDLE,
  type IntentEvent,
  type IntentState,
  intentStep,
  isNotch,
  nextRow,
  type PointerOver,
  shownRow,
  type WheelRows,
  type WheelState,
  wheelSettle,
  wheelStep,
} from "./line-focus.ts";

const spec = PRESETS.terminal;
const row = (r: number) => ({ slot: "b" as const, row: r });
/** Row marks 13 px tall, from y = 0. */
const ROW_PX = 13;
const overAt = (y: number, blank: readonly number[] = []): PointerOver => {
  const r = Math.floor(y / ROW_PX);
  return { kind: "mark", target: row(r), fraction: (y - r * ROW_PX) / ROW_PX, text: !blank.includes(r) };
};

/** Run events at their times (ms), ticking every 16 ms in between, and return the states after each. */
function play(events: [number, IntentEvent][], until: number, from: IntentState = INTENT_IDLE) {
  let s = from;
  let now = 0;
  const seen: IntentState[] = [];
  const advance = (to: number) => {
    for (let t = now + 16; t <= to; t += 16) {
      s = intentStep(s, { type: "tick" }, t);
      seen.push(s);
    }
    now = to;
  };
  for (const [at, e] of events) {
    advance(at);
    s = intentStep(s, e, at);
    seen.push(s);
  }
  advance(until);
  return { state: s, seen };
}

/** Pointer samples every 8 ms from y0 to y1 at `speed` px/ms, starting at `t0`. */
function sweep(t0: number, y0: number, y1: number, speed: number, blank: readonly number[] = []) {
  const events: [number, IntentEvent][] = [];
  const dir = Math.sign(y1 - y0);
  for (let t = 0; ; t += 8) {
    const y = y0 + dir * speed * t;
    if ((dir > 0 && y > y1) || (dir < 0 && y < y1)) break;
    events.push([t0 + t, { type: "pointer", x: 500, y, over: overAt(y, blank) }]);
  }
  return events;
}

test("passing over 10 marks at 1 px/ms brings nothing up", () => {
  const events = sweep(0, 0, 10 * ROW_PX, 1);
  const last = events.at(-1)?.[0] ?? 0;
  events.push([last + 8, { type: "pointer", x: 540, y: 10 * ROW_PX, over: { kind: "away" } }]);
  const { seen } = play(events, last + 1000);
  assert.ok(
    seen.every((s) => s.up === null),
    "no line came up",
  );
});

test("slowing on a mark brings its line up once it has stayed slow for 70 ms", () => {
  // Fast down to row 9, then the pointer stops there.
  const events = sweep(0, 0, 9 * ROW_PX + 6, 1);
  const stop = events.at(-1)?.[0] ?? 0;
  const early = play(events, stop + 60).state;
  assert.equal(early.up, null, "the speed hasn't fallen yet");
  const { state, seen } = play(events, stop + 400);
  assert.deepEqual(state.up, row(9));
  const upAt = seen.findIndex((s) => s.up !== null);
  const since = seen[upAt - 1]?.calmSince ?? null;
  assert.ok(since !== null && since > stop, "the calm spell that brought it up began after the pointer stopped");
});

test("a slow approach brings the line up without stopping", () => {
  const { state } = play(sweep(0, 4 * ROW_PX, 6 * ROW_PX, 0.1), 300);
  assert.notEqual(state.up, null);
});

test("once a line is up, a quick move to another mark takes the focus at once", () => {
  const up = play(sweep(0, 9 * ROW_PX + 6, 9 * ROW_PX + 7, 0.05), 400).state;
  assert.deepEqual(up.up, row(9));
  const fast = sweep(500, 9 * ROW_PX + 7, 12 * ROW_PX + 6, 2);
  const { seen, state } = play(fast, (fast.at(-1)?.[0] ?? 0) + 1, up);
  assert.deepEqual(state.up, row(12));
  assert.ok(
    seen.some((s) => s.up?.row === 10),
    "it passed through row 10 on the way",
  );
});

test("near the edge of a row the focus stays, past 22% it moves", () => {
  const up = play(sweep(0, 9 * ROW_PX + 6, 9 * ROW_PX + 7, 0.05), 400).state;
  const near = intentStep(up, { type: "pointer", x: 500, y: 10 * ROW_PX + 1.3, over: overAt(10 * ROW_PX + 1.3) }, 500);
  assert.deepEqual(near.up, row(9), "10% into row 10");
  const past = intentStep(
    near,
    { type: "pointer", x: 500, y: 10 * ROW_PX + 3.5, over: overAt(10 * ROW_PX + 3.5) },
    510,
  );
  assert.deepEqual(past.up, row(10), "27% into row 10");
});

test("a blank row's mark keeps the line that's up", () => {
  const up = play(sweep(0, 9 * ROW_PX + 6, 9 * ROW_PX + 7, 0.05), 400).state;
  const y = 11 * ROW_PX + 6;
  const blank = intentStep(up, { type: "pointer", x: 500, y, over: overAt(y, [11]) }, 500);
  assert.deepEqual(blank.up, row(9));
});

test("leaving drops the focus after 240 ms, and coming back in time keeps it", () => {
  const up = play(sweep(0, 9 * ROW_PX + 6, 9 * ROW_PX + 7, 0.05), 400).state;
  const away: [number, IntentEvent] = [500, { type: "pointer", x: 600, y: 120, over: { kind: "away" } }];
  assert.deepEqual(play([away], 500 + INTENT.grace - 16, up).state.up, row(9));
  assert.equal(play([away], 500 + INTENT.grace + 16, up).state.up, null);
  const back = play(
    [away, [700, { type: "pointer", x: 500, y: 9 * ROW_PX + 6, over: overAt(9 * ROW_PX + 6) }]],
    1500,
    up,
  );
  assert.deepEqual(back.state.up, row(9));
  assert.equal(back.state.phase, "focused");
});

test("the pointer on the lens keeps the focus up", () => {
  const up = play(sweep(0, 9 * ROW_PX + 6, 9 * ROW_PX + 7, 0.05), 400).state;
  const { state } = play([[500, { type: "pointer", x: 500, y: 300, over: { kind: "lens" } }]], 1500, up);
  assert.deepEqual(state.up, row(9));
});

test("for 700 ms after the focus drops, a mark comes up at once", () => {
  const up = play(sweep(0, 9 * ROW_PX + 6, 9 * ROW_PX + 7, 0.05), 400).state;
  const dropped = play([[500, { type: "pointer", x: 600, y: 120, over: { kind: "away" } }]], 800, up).state;
  assert.equal(dropped.up, null);
  const soon = intentStep(dropped, { type: "pointer", x: 500, y: 4 * ROW_PX + 6, over: overAt(4 * ROW_PX + 6) }, 1050);
  assert.deepEqual(soon.up, row(4), "300 ms after the drop");
  const late = intentStep(dropped, { type: "pointer", x: 500, y: 4 * ROW_PX + 6, over: overAt(4 * ROW_PX + 6) }, 1600);
  assert.equal(late.up, null, "past the warm window it waits for the pointer to slow");
});

test("the keys' focus shows unless the pointer has a line up; Go to row and reset", () => {
  const keys = row(9);
  assert.deepEqual(shownRow(INTENT_IDLE, keys), keys);
  const up = play(sweep(0, 15 * ROW_PX + 6, 15 * ROW_PX + 7, 0.05), 400).state;
  assert.deepEqual(shownRow(up, keys), row(15), "the hovered row shows");
  const dropped = play([[500, { type: "pointer", x: 600, y: 120, over: { kind: "away" } }]], 800, up).state;
  assert.deepEqual(shownRow(dropped, keys), keys, "back to the caret's row after the grace");
  assert.deepEqual(intentStep(up, { type: "goto", target: row(7) }, 900).up, row(7));
  assert.equal(intentStep(INTENT_IDLE, { type: "goto", target: row(7) }, 900).up, null, "nothing up, nothing to move");
  assert.equal(intentStep(up, { type: "reset" }, 900).up, null);
});

/** Rows 0 to 20; rows 5, 10, and 15 to 17 are blank. */
const ROWS: WheelRows = {
  row: 4,
  count: 21,
  text: (r) => r >= 0 && r <= 20 && ![5, 10, 15, 16, 17].includes(r),
  pitch: 30,
};
const wheel = (deltaY: number, deltaMode = 0, ctrlKey = false) => ({ deltaY, deltaMode, ctrlKey });

/** Scroll by `deltas` (px), 16 ms apart, from `row`; returns the last state. */
function scroll(deltas: readonly number[], rows: WheelRows): WheelState {
  let s: WheelState | null = null;
  deltas.forEach((d, i) => {
    const r = wheelStep(s, wheel(d), rows, rows.row, i * 16);
    assert.equal(r?.kind, "scroll");
    if (r?.kind === "scroll") s = r.state;
  });
  assert.ok(s);
  return s;
}

test("wheel notches and continuous scrolling are told apart", () => {
  assert.equal(isNotch(wheel(100)), true);
  assert.equal(isNotch(wheel(-120)), true);
  assert.equal(isNotch(wheel(3, 1)), true, "lines, as Firefox reports a mouse wheel");
  assert.equal(isNotch(wheel(4.5)), false);
  assert.equal(isNotch(wheel(12)), false);
});

test("a trackpad moves a row per pitch and settles on a row with text", () => {
  const s = scroll([30, 30, 30], ROWS);
  assert.ok(Math.abs(s.position - 7) < 1e-9);
  assert.equal(wheelSettle(s, ROWS), 7);
});

test("settling past a blank row goes on in the direction of travel", () => {
  const s = scroll([12, 12], { ...ROWS, row: 4 });
  assert.ok(Math.round(s.position) === 5);
  assert.equal(wheelSettle(s, ROWS), 6);
  const up = scroll([-12, -12, -12, -12], { ...ROWS, row: 7 });
  assert.equal(Math.round(up.position), 5);
  assert.equal(wheelSettle(up, { ...ROWS, row: 7 }), 4);
});

test("a wheel notch steps to the next row with text", () => {
  const r = wheelStep(null, wheel(100), { ...ROWS, row: 9 }, 9, 0);
  assert.deepEqual(r, { kind: "step", row: 11 });
  assert.deepEqual(
    wheelStep(null, wheel(-100), { ...ROWS, row: 0 }, 0, 0),
    { kind: "step", row: 0 },
    "the first row stays",
  );
});

test("past the last row the text moves at 30% and settles back", () => {
  const s = scroll([30, 30], { ...ROWS, row: 20 });
  assert.ok(s.position > 20 && s.position < 21, `at ${s.position}`);
  assert.ok(s.position <= 20.8);
  assert.equal(wheelSettle(s, { ...ROWS, row: 20 }), 20);
});

test("a nudge of under half a row steps a row; Ctrl passes the wheel through", () => {
  const s = scroll([6], ROWS);
  assert.equal(wheelSettle(s, ROWS), 6, "row 5 is blank");
  assert.deepEqual(wheelStep(null, wheel(30, 0, true), ROWS, 4, 0), { kind: "pass" });
});

test("the next row with text skips blanks, and the last row stays", () => {
  const rows = layoutRows(["Purpose.", "", "Where it stands.", "rate_limits is on."].join("\n"), spec.cols);
  const text = (r: number) => (rows[r]?.ink ?? 0) > 0;
  assert.equal(nextRow(rows.length, 0, 1, text), 2);
  assert.equal(nextRow(rows.length, 3, 1, text), null);
  assert.equal(nextRow(rows.length, 2, -1, text), 0);
});

const key = (k: Partial<Parameters<typeof focusKey>[0]>) => ({
  key: "",
  code: "",
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  shiftKey: false,
  ...k,
});

test("the keys: Ctrl+. always; the rest only while a line is in focus; Alt+H does nothing", () => {
  const idle = { focused: false, prefix: false };
  const on = { focused: true, prefix: false };
  assert.equal(focusKey(key({ key: ".", code: "Period", ctrlKey: true }), idle), "toggle");
  assert.equal(focusKey(key({ key: "˜", code: "KeyN", altKey: true }), idle), null, "Option+N types as usual");
  assert.equal(focusKey(key({ key: "˜", code: "KeyN", altKey: true }), on), "next");
  assert.equal(focusKey(key({ key: "π", code: "KeyP", altKey: true }), on), "previous");
  assert.equal(focusKey(key({ key: "©", code: "KeyG", altKey: true }), on), "prefix");
  assert.equal(focusKey(key({ key: "˙", code: "KeyH", altKey: true }), on), null, "no block focus");
  assert.equal(focusKey(key({ key: "g", code: "KeyG", ctrlKey: true }), on), "leave");
  assert.equal(focusKey(key({ key: "Escape", code: "Escape" }), on), "leave");
  assert.equal(focusKey(key({ key: "n", code: "KeyN", ctrlKey: true }), on), null, "Ctrl+N is the browser's");
});

test("after Alt+G, N and P jump to findings and anything else cancels", () => {
  const pre = { focused: true, prefix: true };
  assert.equal(focusKey(key({ key: "n", code: "KeyN" }), pre), "next-finding");
  assert.equal(focusKey(key({ key: "p", code: "KeyP" }), pre), "previous-finding");
  assert.equal(focusKey(key({ key: "Alt", code: "AltLeft", altKey: true }), pre), null);
  assert.equal(focusKey(key({ key: "x", code: "KeyX" }), pre), "cancel");
});
