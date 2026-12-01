import { test } from "node:test";
import assert from "node:assert/strict";
import { marksFor, rowReadout } from "../../lib/analysis/index.ts";
import { PRESETS } from "../../lib/page/index.ts";
import { modelLens, PALETTE } from "../../lib/render/index.ts";
import { CHANGES_PLANE, fitMarks, sheetMarks, stackFromLens, stackLens, toneColor } from "./margin.ts";

test("the old lens picks the first stack once: Structure is Shape on the page, Syntax and Tokens are Cost, Ink nothing", () => {
  assert.deepEqual(stackFromLens("structure"), { stack: "shape", onPage: true });
  assert.deepEqual(stackFromLens("syntax"), { stack: "cost", onPage: true });
  assert.deepEqual(stackFromLens("tokens"), { stack: "cost", onPage: true });
  assert.deepEqual(stackFromLens("repetition"), { stack: "repetition", onPage: true });
  assert.deepEqual(stackFromLens("ink"), { stack: "shape", onPage: false });
});

test("tones take the desk style's data colors", () => {
  const { deco } = PALETTE;
  assert.equal(toneColor("shape", "prose"), deco.jade);
  assert.equal(toneColor("shape", "structured"), deco.brass);
  assert.equal(toneColor("shape", "heading"), deco.lapis);
  assert.equal(toneColor("cost", "strong"), deco.vermilion);
  assert.equal(toneColor("cost", "moderate"), deco.coral);
  assert.equal(toneColor("repetition", "strong"), deco.amethyst);
  assert.equal(toneColor("repetition", "moderate"), deco.lilac);
  assert.equal(toneColor("changes", "changed"), deco.lapis);
  assert.equal(toneColor("changes", "same"), deco.pewter);
  assert.equal(toneColor("cost", "plain"), deco.pewter);
});

test("the sheet's marks carry each row's color and finding, a ring, and a brass page mark", () => {
  const text = "The limiter is written and tested on its own.\nowner: Priya";
  const marks = marksFor(rowReadout(text, PRESETS.terminal), "shape", null);
  const sheet = fitMarks(sheetMarks(text, marks, "shape", 1), 60);
  assert.equal(sheet.rows.length, 60);
  assert.equal(sheet.rows[0]?.color, PALETTE.deco.jade);
  assert.equal(sheet.rows[1]?.color, PALETTE.deco.brass);
  assert.equal(sheet.rows[1]?.ring, true);
  assert.equal(sheet.rows[0]?.ring, false);
  assert.equal(sheet.page?.color, PALETTE.deco.brass);
});

test("the sheet's lens: the stack's on the page, on one row while a card previews it, else Ink", () => {
  assert.deepEqual(stackLens("shape", true, null), { lens: "structure", lensRow: -1 });
  assert.deepEqual(stackLens("cost", false, 10), { lens: "tokens", lensRow: 10 });
  assert.deepEqual(stackLens("repetition", false, null), { lens: "ink", lensRow: -1 });
  assert.deepEqual(stackLens("changes", true, null), { lens: modelLens(CHANGES_PLANE), lensRow: -1 });
});
