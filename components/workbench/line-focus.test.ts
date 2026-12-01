import { test } from "node:test";
import assert from "node:assert/strict";
import { rowReadout } from "../../lib/analysis/index.ts";
import { layoutRows, PRESETS } from "../../lib/page/index.ts";
import {
  blockRows,
  fociFor,
  focusKey,
  HOVER_IDLE,
  type HoverState,
  hoverDeadline,
  hoverStep,
  matchedRow,
  nextRow,
  PAUSE,
  relatedRow,
  shownRow,
} from "./line-focus.ts";

const spec = PRESETS.terminal;
const row = (r: number) => ({ slot: "b" as const, row: r });

/** Run events at their times, ticking at every deadline in between. */
function play(events: [number, Parameters<typeof hoverStep>[1]][], until: number): HoverState {
  let s = HOVER_IDLE;
  let now = 0;
  const advance = (to: number) => {
    for (let d = hoverDeadline(s); d !== null && d <= to; d = hoverDeadline(s)) {
      now = d;
      s = hoverStep(s, { type: "tick" }, now);
    }
    now = to;
  };
  for (const [at, e] of events) {
    advance(at);
    s = hoverStep(s, e, now);
  }
  advance(until);
  return s;
}

test("a line comes up after the pointer rests on its mark for 200 ms", () => {
  assert.equal(play([[0, { type: "mark", target: row(9) }]], PAUSE.rise - 1).up, null);
  assert.deepEqual(play([[0, { type: "mark", target: row(9) }]], PAUSE.rise).up, row(9));
});

test("passing over 10 marks at less than 200 ms each brings nothing up", () => {
  const events: [number, Parameters<typeof hoverStep>[1]][] = [];
  for (let i = 0; i < 10; i++) events.push([i * 150, { type: "mark", target: row(i) }]);
  events.push([1500, { type: "mark", target: null }]);
  assert.equal(play(events, 3000).up, null);
});

test("while one line is up, another mark takes over after 100 ms", () => {
  const s = play(
    [
      [0, { type: "mark", target: row(9) }],
      [300, { type: "mark", target: row(10) }],
    ],
    300 + PAUSE.switch - 1,
  );
  assert.deepEqual(s.up, row(9), "not yet");
  const t = play(
    [
      [0, { type: "mark", target: row(9) }],
      [300, { type: "mark", target: row(10) }],
    ],
    300 + PAUSE.switch,
  );
  assert.deepEqual(t.up, row(10));
});

test("crossing to the caption within 150 ms keeps the line up", () => {
  const s = play(
    [
      [0, { type: "mark", target: row(9) }],
      [400, { type: "mark", target: null }],
      [520, { type: "caption", inside: true }],
    ],
    2000,
  );
  assert.deepEqual(s.up, row(9));
});

test("leaving the marks and the caption drops the line 150 ms later", () => {
  const events: [number, Parameters<typeof hoverStep>[1]][] = [
    [0, { type: "mark", target: row(9) }],
    [400, { type: "mark", target: null }],
  ];
  assert.deepEqual(play(events, 400 + PAUSE.grace - 1).up, row(9));
  assert.equal(play(events, 400 + PAUSE.grace).up, null);
  const back = play([...events, [500, { type: "mark", target: row(9) }]], 2000);
  assert.deepEqual(back.up, row(9), "back on the mark in time, it stays");
});

test("Go to row brings that row up at once", () => {
  const s = play(
    [
      [0, { type: "mark", target: row(22) }],
      [300, { type: "caption", inside: true }],
      [400, { type: "goto", target: row(7) }],
    ],
    1000,
  );
  assert.deepEqual(s.up, row(7));
});

const TEXT = [
  "Purpose.",
  "",
  "Where it stands.",
  "rate_limits is on.",
  "Rollback: turn it off.",
  "",
  "rate_limits is on.",
].join("\n");

test("blocks run between blank rows; the next row with text skips blanks", () => {
  const rows = layoutRows(TEXT, spec.cols);
  assert.deepEqual(blockRows(rows, 3), [2, 4]);
  assert.equal(blockRows(rows, 1), null);
  const text = (r: number) => (rows[r]?.ink ?? 0) > 0;
  assert.equal(nextRow(rows.length, 0, 1, text), 2);
  assert.equal(nextRow(rows.length, 6, 1, text), null, "the last row stays");
  assert.equal(nextRow(rows.length, 2, -1, text), 0);
});

test("the related line is a duplicate before a restatement", () => {
  const readout = rowReadout(TEXT, spec);
  assert.equal(relatedRow(readout, 6, 0.85), 3);
  assert.equal(relatedRow(readout, 4, 0.85), null);
  const restating = rowReadout(TEXT, spec, {
    semantic: {
      text: TEXT,
      restateAt: 0.85,
      pairs: [
        {
          value: 0.9,
          spans: [
            { start: TEXT.indexOf("Rollback"), end: TEXT.indexOf("Rollback") + 8 },
            { start: 0, end: 8 },
          ],
        },
      ],
    },
  });
  assert.equal(relatedRow(restating, 4, 0.85), 0);
  assert.equal(relatedRow(restating, 4, 0.95), null, "not close enough");
});

test("in Compare, a line's match on the other sheet is related; a changed line has none", () => {
  const before = ["Title", "", "one", "two", "three"].join("\n");
  const after = ["Title", "", "zero", "one", "two", "new"].join("\n");
  const a = { text: before, readout: rowReadout(before, spec) };
  const b = { text: after, readout: rowReadout(after, spec) };
  assert.equal(matchedRow(b, a, 4), 3, "B's 'two' is A's row 3");
  assert.equal(matchedRow(b, a, 2), null, "B's 'zero' is new");
  const foci = fociFor(
    { slot: "b", row: 4, block: null },
    { a, b },
    { compare: true, restateAt: { a: null, b: null } },
  );
  assert.deepEqual(foci.b, [{ rows: [4, 4], emphasis: "primary" }]);
  assert.deepEqual(foci.a, [{ rows: [3, 3], emphasis: "related" }]);
});

test("a block lifts as one primary focus, with no related line", () => {
  const sheet = { text: TEXT, readout: rowReadout(TEXT, spec) };
  const foci = fociFor(
    { slot: "a", row: 3, block: [2, 4] },
    { a: sheet, b: sheet },
    { compare: false, restateAt: { a: null, b: null } },
  );
  assert.deepEqual(foci.a, [{ rows: [2, 4], emphasis: "primary" }]);
  assert.deepEqual(foci.b, []);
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

test("the keys: Ctrl+. always; the rest only while a line is in focus", () => {
  const idle = { focused: false, prefix: false };
  const on = { focused: true, prefix: false };
  assert.equal(focusKey(key({ key: ".", code: "Period", ctrlKey: true }), idle), "toggle");
  assert.equal(focusKey(key({ key: "˜", code: "KeyN", altKey: true }), idle), null, "Option+N types as usual");
  assert.equal(focusKey(key({ key: "˜", code: "KeyN", altKey: true }), on), "next");
  assert.equal(focusKey(key({ key: "π", code: "KeyP", altKey: true }), on), "previous");
  assert.equal(focusKey(key({ key: "©", code: "KeyG", altKey: true }), on), "prefix");
  assert.equal(focusKey(key({ key: "˙", code: "KeyH", altKey: true }), on), "block");
  assert.equal(focusKey(key({ key: "g", code: "KeyG", ctrlKey: true }), on), "leave");
  assert.equal(focusKey(key({ key: "Escape", code: "Escape" }), on), "leave");
  assert.equal(focusKey(key({ key: "n", code: "KeyN", ctrlKey: true }), on), null, "Ctrl+N is the browser's");
});

test("after Alt+G, N and P jump between findings; anything else cancels", () => {
  const prefix = { focused: true, prefix: true };
  assert.equal(focusKey(key({ key: "n", code: "KeyN" }), prefix), "next-finding");
  assert.equal(focusKey(key({ key: "p", code: "KeyP" }), prefix), "previous-finding");
  assert.equal(focusKey(key({ key: "Alt", code: "AltLeft", altKey: true }), prefix), null, "a modifier alone waits");
  assert.equal(focusKey(key({ key: "x", code: "KeyX" }), prefix), "cancel");
});

test("hovering shows the pointer's row; when it drops, the focus returns to the caret's row", () => {
  const keys = row(9);
  const hovering = play([[0, { type: "mark", target: row(15) }]], PAUSE.rise);
  assert.deepEqual(shownRow(hovering, keys), row(15));
  const left = play(
    [
      [0, { type: "mark", target: row(15) }],
      [300, { type: "mark", target: null }],
    ],
    300 + PAUSE.grace,
  );
  assert.deepEqual(shownRow(left, keys), row(9));
});
