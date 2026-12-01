import { test } from "node:test";
import assert from "node:assert/strict";
import { lineMatches, matchedLines } from "./match.ts";

test("each line of the newer text maps to the line it matches in the older one", () => {
  const before = ["title", "a", "b", "c", "end"];
  const after = ["title", "a", "new", "c", "end", "extra"];
  assert.deepEqual(lineMatches(before, after), [0, 1, null, 3, 4, null]);
  assert.deepEqual(matchedLines(before, after), [true, true, false, true, true, false]);
});

test("a moved block matches in order, with the shared ends", () => {
  const before = ["x", "one", "two", "three", "y"];
  const after = ["x", "three", "one", "two", "y"];
  assert.deepEqual(lineMatches(before, after), [0, null, 1, 2, 4]);
});
