import { test } from "node:test";
import assert from "node:assert/strict";
import { CHANGE_MARK, changedRows, changesPlane } from "./changes.ts";

const A4 = { cols: 80, rows: 60 };

test("a changed line and an added one: rows 2 and 4 are marked, 1 and 3 are not", () => {
  assert.deepEqual(changedRows("a\nb\nc", "a\nB\nc\nd", 80), [1, 3]);
});

test("a changed line that wraps: every row it takes is marked", () => {
  const long = "x".repeat(100);
  const before = "Where it stands.\nshort\nNext steps.";
  const after = `Where it stands.\n${long}\nNext steps.`;
  assert.deepEqual(changedRows(before, after, 80), [1, 2]);
});

test("identical letters mark nothing", () => {
  const text = "HANDOFF\n\nWhere it stands.\n- one\n- two\n";
  assert.deepEqual(changedRows(text, text, 80), []);
});

test("with nothing before, every row is marked", () => {
  assert.deepEqual(changedRows("", "a\nb", 80), [0, 1]);
});

test("lines are matched in order, so a moved line is marked where it lands", () => {
  // "c" moves to the top: the longest common run is a, b, so only the new "c" row is marked.
  assert.deepEqual(changedRows("a\nb\nc", "c\na\nb", 80), [0]);
});

test("repeated blank lines match without marking the unchanged ones", () => {
  const before = "One.\n\nTwo.\n\nThree.";
  const after = "One.\n\nTwo, changed.\n\nThree.";
  assert.deepEqual(changedRows(before, after, 80), [2]);
});

test("the plane covers the page's grid and marks only the changed rows", () => {
  const after = "a\nB\nc\nd";
  const plane = changesPlane(after, changedRows("a\nb\nc", after, A4.cols), A4);
  assert.equal(plane.length, A4.cols * A4.rows);
  for (let row = 0; row < A4.rows; row++) {
    const expected = row === 1 || row === 3 ? CHANGE_MARK : 0;
    const cells = plane.subarray(row * A4.cols, (row + 1) * A4.cols);
    assert.ok(
      cells.every((v) => Math.abs(v - expected) < 1e-6),
      `row ${row + 1}`,
    );
  }
});

test("the plane grows with a letter longer than the page", () => {
  const after = Array.from({ length: 63 }, (_, i) => `line ${i + 1}`).join("\n");
  const plane = changesPlane(after, [62], A4);
  assert.equal(plane.length, A4.cols * 63);
  assert.ok(Math.abs((plane[62 * A4.cols] ?? 0) - CHANGE_MARK) < 1e-6);
});
