import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_COPY, DEMO_PATH } from "./demo-copy.ts";

test("the note says it's a demo and that nothing is saved, on one line with no steps", () => {
  assert.equal(DEMO_COPY.note, "Letters demo · nothing is saved");
  assert.doesNotMatch(DEMO_COPY.note, /\n/);
  assert.match(DEMO_COPY.noteHint, /sends nothing and stores nothing/);
  assert.match(DEMO_COPY.tryItHint, /Nothing is saved/);
  assert.equal("steps" in DEMO_COPY, false);
});

test("the demo is served at /demo/letters", () => {
  assert.equal(DEMO_PATH, "/demo/letters");
});

test("the demo's words make no claim about a letter's truth or trust", () => {
  for (const text of [...Object.values(DEMO_COPY).flat()]) {
    assert.doesNotMatch(text, /trust|score|verified|true\b/i, text);
  }
});
