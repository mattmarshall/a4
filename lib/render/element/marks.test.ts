import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS } from "../../page/index.ts";
import { marksRowCount, toPaintMarks } from "./marks.ts";

const T = PRESETS.terminal;
const rows = (n: number) => Array.from({ length: n }, () => ({ color: "red", finding: 0 as const }));

test("marks need one row per row of the text's grid: the page's, or more past it", () => {
  assert.equal(marksRowCount("three\nshort\nlines", T), 60);
  assert.equal(marksRowCount(Array.from({ length: 63 }, () => "x").join("\n"), T), 63);
  const marks = toPaintMarks({ text: "hello", rows: rows(60), page: { color: "blue", finding: 2 } }, T);
  assert.equal(marks.rows.length, 60);
  assert.deepEqual(marks.page, { color: "blue", finding: 2 });
});

test("the wrong row count, or a bad finding, is a RangeError", () => {
  assert.throws(() => toPaintMarks({ text: "hello", rows: rows(3) }, T), RangeError);
  // A finding of 3, as script outside TypeScript could pass.
  const bad = JSON.parse(JSON.stringify([...rows(59), { color: "red", finding: 3 }]));
  assert.throws(() => toPaintMarks({ text: "hello", rows: bad }, T), RangeError);
});
