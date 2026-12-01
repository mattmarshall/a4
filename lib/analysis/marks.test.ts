import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS } from "../page/index.ts";
import { marksFor } from "./marks.ts";
import { rowReadout } from "./readout.ts";

const A4 = PRESETS.terminal;
const tones = (text: string, stack: Parameters<typeof marksFor>[1], opts = {}, restateAt: number | null = null) =>
  marksFor(rowReadout(text, A4, opts), stack, restateAt).rows.map((r) => r.tone);

test("shape: a sentence and a field take different tones, and a blank row none", () => {
  assert.deepEqual(tones("The limiter is written and tested on its own.\nowner: Priya\n", "shape"), [
    "prose",
    "structured",
    "none",
  ]);
});

test("cost: scaffolding is strong and a plain sentence plain", () => {
  assert.deepEqual(tones('{"a": [1, 2], "b": {"c": 3}}\nThe rollout holds at half of the keys for now.', "cost"), [
    "strong",
    "plain",
  ]);
});

test("repetition: a term used 6 times is strong, 3 to 5 moderate", () => {
  const six = Array.from({ length: 6 }, (_, i) => `rollout step ${i + 1}`).join("\n");
  assert.equal(tones(six, "repetition")[0], "strong");
  const three = ["keys here", "keys there", "keys again", "nothing else"].join("\n");
  assert.deepEqual(tones(three, "repetition"), ["moderate", "moderate", "moderate", "plain"]);
});

test("repetition: a restated line is strong once the model has scored, and only terms count before", () => {
  const text = "Turn the flag off to roll back.\nRolling back means turning the flag off.";
  const semantic = {
    text,
    restateAt: 0.85,
    pairs: [
      {
        spans: [
          { start: 0, end: 31 },
          { start: 32, end: text.length },
        ],
        value: 0.91,
      },
    ],
  };
  assert.deepEqual(tones(text, "repetition", { semantic }, 0.85), ["strong", "strong"]);
  assert.deepEqual(tones(text, "repetition", {}, 0.85), ["plain", "plain"]);
});

test("changes: changed lines against the reference, plain with none", () => {
  const before = "one\ntwo\nthree\nfour\nfive";
  const after = "one\ntwo\nthree\nfour\nFIVE";
  assert.deepEqual(tones(after, "changes", { reference: before }), ["same", "same", "same", "same", "changed"]);
  assert.deepEqual(tones(after, "changes"), ["plain", "plain", "plain", "plain", "plain"]);
});

test("rows past the page take 'over' in every stack, and findings set the level", () => {
  // Distinct words, so only the rows past the page have findings.
  const text = Array.from({ length: 63 }, (_, i) => `w${i}x`).join("\n");
  for (const stack of ["shape", "cost", "repetition", "changes"] as const) {
    const m = marksFor(rowReadout(text, A4), stack, null);
    assert.deepEqual(
      m.rows.slice(60).map((r) => r.tone),
      ["over", "over", "over"],
      stack,
    );
    assert.equal(m.rows[60]?.finding, 2);
    assert.equal(m.rows[0]?.finding, 0);
    assert.equal(m.page.finding, 2);
    assert.equal(m.page.fill, 1);
  }
});
