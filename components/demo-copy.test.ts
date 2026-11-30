import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_COPY, DEMO_PATH } from "./demo-copy.ts";

test("the demo walks through four steps, in the order of the loop", () => {
  assert.deepEqual(DEMO_COPY.steps, [
    "Read the draft beside the last accepted letter",
    "Seal it: Accept, or Return with a reason",
    "See its postmark",
    "See what the next session receives",
  ]);
});

test("the banner says it's a demo and that nothing is saved", () => {
  assert.match(DEMO_COPY.title, /^Letters demo/);
  assert.match(DEMO_COPY.title, /nothing here is saved/);
  assert.match(DEMO_COPY.note, /sends nothing and stores nothing/);
  assert.match(DEMO_COPY.tryItHint, /Nothing is saved/);
});

test("the demo is served at /demo/letters", () => {
  assert.equal(DEMO_PATH, "/demo/letters");
});

test("the demo's words make no claim about a letter's truth or trust", () => {
  for (const text of [...Object.values(DEMO_COPY).flat()]) {
    assert.doesNotMatch(text, /trust|score|verified|true\b/i, text);
  }
});
