import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PRESET, pageSpec } from "../../page/index.ts";
import { type ScreenQuad, slotRegion, stripLayout } from "../focus/layout.ts";
import { placeStrips, primaryIndex, type ViewStrip } from "./strips.ts";

const spec = pageSpec(DEFAULT_PRESET, "a4");
const scale = 3;
const canvas = { w: spec.paperW * scale, h: spec.paperH * scale };

function strip(
  row: number,
  leaving: boolean,
  last = row,
): { view: ViewStrip; request: Parameters<typeof stripLayout>[1][number] } {
  const region = slotRegion(spec, [row, last], 60);
  const x0 = region.x * scale;
  const y0 = region.y * scale;
  const x1 = x0 + region.w * scale;
  const y1 = y0 + region.h * scale;
  const slot: ScreenQuad = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
  return {
    view: { key: `primary:${row}-${last}`, region, emphasis: "primary", t: leaving ? 0.5 : 0.2, leaving },
    request: { emphasis: "primary", region, slot, cellH: spec.cellH },
  };
}

test("a sinking strip keeps its place, and a new focus is laid out as if alone", () => {
  const last = new Map();
  const old = strip(11, false);
  const [before] = placeStrips(canvas, [old.view], [old.request], last);
  const sinking = { ...old, view: { ...old.view, leaving: true } };
  const block = strip(10, false, 13);
  const rects = placeStrips(canvas, [sinking.view, block.view], [sinking.request, block.request], last);
  assert.deepEqual(rects[0], before, "the sinking strip didn't move");
  assert.deepEqual(rects[1], stripLayout(canvas, [block.request])[0], "the new one takes its own best place");
  assert.equal(primaryIndex([sinking.view, block.view]), 1, "the primary is the one rising");
});
