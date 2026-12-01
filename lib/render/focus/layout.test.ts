import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PRESET, pageSpec } from "../../page/index.ts";
import { quadBox, type ScreenQuad, STRIP, slotRegion, stripLayout, type StripRequest } from "./layout.ts";

const spec = pageSpec(DEFAULT_PRESET, "a4");

/** A flat, untilted sheet drawn at `scale` CSS px per mm, its top-left at (`left`, `top`) on the canvas. */
function flatQuad(region: ReturnType<typeof slotRegion>, scale: number, left = 0, top = 0): ScreenQuad {
  const x0 = left + region.x * scale;
  const y0 = top + region.y * scale;
  const x1 = x0 + region.w * scale;
  const y1 = y0 + region.h * scale;
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

function request(row: number, used: number, scale: number, emphasis: "primary" | "related" = "primary"): StripRequest {
  const region = slotRegion(spec, [row, row], used);
  return { emphasis, region, slot: flatQuad(region, scale), cellH: spec.cellH };
}

const overlap = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("a short line shows 8 columns", () => {
  assert.equal(slotRegion(spec, [4, 4], "Gotchas.".length).cols, 8);
  assert.equal(slotRegion(spec, [4, 4], 3).cols, 8);
});

test("the slot widens to the caret's column", () => {
  assert.equal(slotRegion(spec, [4, 4], 10, 30).cols, 31);
  assert.equal(slotRegion(spec, [4, 4], 200).cols, spec.cols);
});

test("row 0 on a sheet that fills the canvas goes below its slot, inside the canvas", () => {
  const scale = 3;
  const canvas = { w: spec.paperW * scale, h: spec.paperH * scale };
  const [strip] = stripLayout(canvas, [request(0, 40, scale)]);
  assert.ok(strip);
  assert.equal(strip.below, true);
  assert.ok(strip.y >= 0 && strip.y + strip.h <= canvas.h);
});

test("a row lower down goes above its slot", () => {
  const scale = 3;
  const canvas = { w: spec.paperW * scale, h: spec.paperH * scale };
  const [strip] = stripLayout(canvas, [request(30, 40, scale)]);
  assert.equal(strip?.below, false);
});

test("cells are 1.5 times the slot's, and at least 16 px", () => {
  const big = 4;
  const canvas = { w: 2000, h: 2000 };
  const [a] = stripLayout(canvas, [request(30, 20, big)]);
  assert.ok(Math.abs((a?.cellPx ?? 0) - STRIP.scale * spec.cellH * big) < 1e-6);
  const [b] = stripLayout(canvas, [request(30, 20, 1)]);
  assert.equal(b?.cellPx, STRIP.minCell);
});

test("a long line fits the canvas width, less 16 px each side", () => {
  const scale = 3;
  const canvas = { w: spec.paperW * scale, h: spec.paperH * scale };
  const [strip] = stripLayout(canvas, [request(30, spec.cols, scale)]);
  assert.ok(strip);
  assert.ok(strip.x >= STRIP.margin - 1e-6);
  assert.ok(strip.x + strip.w <= canvas.w - STRIP.margin + 1e-6);
});

test("no strip covers its slot", () => {
  const scale = 3;
  const canvas = { w: spec.paperW * scale, h: spec.paperH * scale };
  for (const row of [0, 1, 10, 30, 58, 59]) {
    const r = request(row, 60, scale);
    const [strip] = stripLayout(canvas, [r]);
    assert.ok(strip && !overlap(strip, quadBox(r.slot)), `row ${row}`);
  }
});

test("a related strip is 75% of the primary, and clear of it and of both slots", () => {
  const scale = 3;
  const canvas = { w: spec.paperW * scale, h: spec.paperH * scale };
  const primary = request(20, 60, scale);
  for (const row of [12, 18, 19, 21, 22, 40]) {
    const related = request(row, 60, scale, "related");
    const [p, r] = stripLayout(canvas, [primary, related]);
    assert.ok(p && r);
    assert.ok(Math.abs(r.cellPx - p.cellPx * STRIP.related) < 1e-6, `row ${row} size`);
    assert.ok(!overlap(p, r), `row ${row} overlaps the primary`);
    assert.ok(!overlap(r, quadBox(primary.slot)), `row ${row} covers the primary's slot`);
    assert.ok(!overlap(r, quadBox(related.slot)), `row ${row} covers its own slot`);
  }
});

test("a block shrinks to fit the roomier side", () => {
  const scale = 1.5;
  const canvas = { w: spec.paperW * scale, h: spec.paperH * scale };
  const region = slotRegion(spec, [20, 45], 70);
  const [strip] = stripLayout(canvas, [
    { emphasis: "primary", region, slot: flatQuad(region, scale), cellH: spec.cellH },
  ]);
  assert.ok(strip);
  assert.ok(strip.y >= STRIP.margin - 1e-6 && strip.y + strip.h <= canvas.h - STRIP.margin + 1e-6);
  assert.ok(!overlap(strip, quadBox(flatQuad(region, scale))));
});
