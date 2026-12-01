import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS } from "../page/index.ts";
import { rowReadout } from "./readout.ts";
import { termRanges } from "./terms.ts";

const A4 = PRESETS.terminal;

test("kinds: a sentence is prose and a field is structured", () => {
  const r = rowReadout("The limiter is written and tested on its own.\nowner: Priya", A4);
  assert.equal(r.rows[0]?.kind, "prose");
  assert.equal(r.rows[1]?.kind, "structured");
});

test("cost: a JSON line averages under 3.3 characters per token, a sentence 3.8 or more", () => {
  const r = rowReadout('{"a": [1, 2], "b": {"c": 3}}\nThe rollout holds at half of the keys for now.', A4);
  const json = r.rows[0]?.charsPerToken ?? 0;
  const prose = r.rows[1]?.charsPerToken ?? 0;
  assert.ok(json < 3.3, `JSON ${json}`);
  assert.ok(prose >= 3.8, `prose ${prose}`);
  assert.equal(rowReadout("\n", A4).rows[0]?.charsPerToken, null);
});

test("repeated terms: counted over the page, three uses or more, most used first", () => {
  const text = ["rollout keys alpha", "rollout keys beta", "rollout keys gamma", "rollout once"].join("\n");
  const r = rowReadout(text, A4);
  assert.deepEqual(r.rows[3]?.repeated, [{ term: "rollout", count: 4 }]);
  assert.deepEqual(
    r.rows[0]?.repeated.map((t) => t.term),
    ["rollout", "keys"],
  );
  assert.deepEqual(
    r.rows[0]?.findings.map((f) => f.kind),
    ["overused"],
  );
});

test("duplicates: rows 4 and 12 hold the same line, and each names the other", () => {
  const lines = Array.from({ length: 14 }, (_, i) => `distinct line number ${i + 1}`);
  lines[3] = "- Run npm test before every commit.";
  lines[11] = "- Run npm test before every commit.";
  const r = rowReadout(lines.join("\n"), A4);
  assert.equal(r.rows[3]?.duplicateOf, 11);
  assert.equal(r.rows[11]?.duplicateOf, 3);
  assert.ok(r.rows[3]?.findings.some((f) => f.kind === "duplicate" && f.level === "warning"));
  assert.equal(r.rows[0]?.duplicateOf, null);
});

test("a semantic pair at 0.9 maps from its spans to rows, and restates at 0.85", () => {
  const text = "Turn the flag off to roll back.\nOther words here.\nRolling back means turning the flag off.";
  const second = text.indexOf("Rolling");
  const semantic = {
    text,
    restateAt: 0.85,
    pairs: [
      {
        spans: [
          { start: 0, end: 31 },
          { start: second, end: text.length },
        ],
        value: 0.9,
      },
    ],
  };
  const r = rowReadout(text, A4, { semantic });
  assert.deepEqual(r.rows[0]?.closest, { row: 2, similarity: 0.9 });
  assert.deepEqual(r.rows[2]?.closest, { row: 0, similarity: 0.9 });
  assert.ok(r.rows[2]?.findings.some((f) => f.kind === "restates" && f.row === 0));
  assert.equal(r.semantic, true);
  // Pairs for other text are ignored.
  const stale = rowReadout(`${text}!`, A4, { semantic });
  assert.equal(stale.rows[0]?.closest, null);
  assert.equal(stale.semantic, false);
});

test("changes: lines not in the reference, and null without one", () => {
  const before = "HANDOFF\nWhere it stands. 10%.\nNext steps.";
  const after = "HANDOFF\nWhere it stands. 50%.\nNext steps.\n";
  const r = rowReadout(after, A4, { reference: before });
  assert.deepEqual(
    r.rows.map((x) => x.changed),
    [false, true, false, false],
  );
  assert.equal(r.changedLines, 1);
  const none = rowReadout(after, A4);
  assert.equal(none.rows[1]?.changed, null);
  assert.equal(none.changedLines, null);
});

test("findings: past the page is a warning, and a nearly full row a note", () => {
  const long = "x".repeat(77);
  const lines = Array.from({ length: 62 }, (_, i) => (i === 0 ? long : `row ${i + 1}`));
  const r = rowReadout(lines.join("\n"), A4);
  assert.ok(r.rows[0]?.findings.some((f) => f.kind === "nearly-full" && f.level === "note"));
  assert.ok(r.rows[60]?.findings.some((f) => f.kind === "past-page" && f.level === "warning"));
  assert.equal(r.rows[60]?.pastPage, true);
  assert.equal(r.rows[59]?.pastPage, false);
  assert.equal(r.hasWarning, true);
  assert.equal(r.rowsUsed, 62);
});

test("a wrapped line's rows share its readings, and its findings sit on its first row", () => {
  // Two rows, the second well short of full.
  const line = `rollout ${"word ".repeat(25)}`.trim();
  const text = [line, "rollout", "rollout", "rollout"].join("\n");
  const r = rowReadout(text, A4);
  assert.equal(r.rows[0]?.line, 0);
  assert.equal(r.rows[1]?.line, 0);
  assert.equal(r.rows[1]?.continuation, true);
  assert.equal(r.rows[1]?.lineRow, 0);
  assert.deepEqual(r.rows[1]?.repeated, r.rows[0]?.repeated);
  assert.ok((r.rows[0]?.findings.length ?? 0) > 0);
  assert.equal(r.rows[1]?.findings.length, 0);
});

test("termRanges finds every use of a term, whatever its case", () => {
  assert.deepEqual(termRanges("Rollout one, rollout two", "rollout"), [
    { start: 0, end: 7 },
    { start: 13, end: 20 },
  ]);
});
