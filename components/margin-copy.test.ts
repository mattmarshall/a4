import { test } from "node:test";
import assert from "node:assert/strict";
import { rowReadout } from "../lib/analysis/index.ts";
import { PRESETS } from "../lib/page/index.ts";
import { findingSentence, MARGIN_WORDS, markTerm, pageLines, rowHeading, rowReadings, goToRow } from "./margin-copy.ts";

const A4 = PRESETS.terminal;
const ctx = { reference: null, restateAt: null } as const;

test("a card leads with the chosen stack's reading, then the others", () => {
  const text = ["rollout one", "rollout two", "rollout three", "rollout four", "rollout five", "rollout six"].join(
    "\n",
  );
  const row = rowReadout(text, A4).rows[0];
  assert.ok(row);
  const { first, rest } = rowReadings(row, "repetition", ctx);
  assert.equal(first, "Repeats “rollout” ×6");
  assert.equal(rest.length, 3);
  assert.match(rest[0] ?? "", /line$/);
  assert.match(rest[1] ?? "", /tokens? ·/);
  assert.equal(rest[2], MARGIN_WORDS.nothingToCompare);
  assert.equal(rowHeading(row, 80), "Row 1 · 11 of 80 columns");
});

test("Changes reads against the letter before or the other sheet, and says when there's nothing", () => {
  const r = rowReadout("one\nTWO", A4, { reference: "one\ntwo" });
  const [same, changed] = r.rows;
  assert.ok(same && changed);
  assert.equal(
    rowReadings(changed, "changes", { reference: "letter", restateAt: null }).first,
    "Changed since the letter before",
  );
  assert.equal(rowReadings(same, "changes", { reference: "sheet", restateAt: null }).first, "Same as the other sheet");
  assert.equal(rowReadings(same, "changes", ctx).first, "Nothing to compare against");
});

test("findings read as sentences, and actions name their row and term", () => {
  assert.equal(
    findingSentence({ kind: "restates", level: "warning", row: 6, similarity: 0.912 }, 80),
    "Restates row 7 (0.91)",
  );
  assert.equal(findingSentence({ kind: "duplicate", level: "warning", row: 11 }, 80), "The same line as row 12");
  assert.equal(
    findingSentence({ kind: "overused", level: "note", term: "rollout", count: 6 }, 80),
    "“rollout” appears 6 times on this page",
  );
  assert.equal(
    findingSentence({ kind: "nearly-full", level: "note", columns: 77 }, 80),
    "Nearly full: 77 of 80 columns",
  );
  assert.equal(goToRow(6), "Go to row 7");
  assert.equal(markTerm("rollout", false), "Mark “rollout”");
  assert.equal(markTerm("rollout", true), "Unmark “rollout”");
});

test("the page card reads rows, tokens, changed lines, and rows with findings", () => {
  const r = rowReadout("one\nTWO\nthree", A4, { reference: "one\ntwo\nthree" });
  const lines = pageLines(r, "letter");
  assert.match(lines[0] ?? "", /^3 of 60 rows · ≈\d+ tokens?$/);
  assert.equal(lines[1], "1 line changed since the letter before");
  assert.equal(lines[2], "0 rows with findings");
});

test("the margin's words make no trust claim", () => {
  const all = JSON.stringify(MARGIN_WORDS);
  assert.doesNotMatch(all, /trust|score|verified/i);
});
