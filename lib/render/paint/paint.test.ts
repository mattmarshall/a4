import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../../analysis/index.ts";
import { INCIDENT_JSON, INCIDENT_NARRATIVE, WELCOME } from "../../content/index.ts";
import { layoutRows, PAPER_SIZES, PRESETS, type LensId } from "../../page/index.ts";

const PAPER_H = PAPER_SIZES.a4.h;
import { SHEET_STYLE } from "../element/style.ts";
import { PALETTE } from "../palette.ts";
import type { PaintSettings } from "./frame.ts";
import { HEAT_MAX_ALPHA, heatFill } from "./heat.ts";
import { slotRegion } from "../focus/layout.ts";
import { pageModel, withMarks, withSlots, type MarksMode, type PagePlane, type PaintMarks } from "./model.ts";
import { paintPage } from "./page.ts";
import type { Paint2D, PaintSurface } from "./paint2d.ts";
import { printRows } from "./print.ts";
import { markAt, markGeometry } from "./rules.ts";
import { paintStrip } from "./strip.ts";
import { PAINT_THEME } from "./theme.ts";

const T = PRESETS.terminal;
const K = 4;

interface Op {
  op: "fillRect" | "fillText" | "stroke" | "clip" | "fill";
  args: (number | string)[];
  fill: string;
  font: string;
}

/** A Paint2D that records every draw with the fill and font in effect. */
function recording(): { surface: PaintSurface; ops: Op[] } {
  const ops: Op[] = [];
  const ctx: Paint2D = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    setTransform() {},
    clearRect() {},
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    moveTo() {},
    lineTo() {},
    clip() {
      ops.push({ op: "clip", args: [], fill: String(ctx.fillStyle), font: ctx.font });
    },
    stroke() {
      ops.push({ op: "stroke", args: [], fill: String(ctx.strokeStyle), font: ctx.font });
    },
    fill() {
      ops.push({ op: "fill", args: [], fill: String(ctx.fillStyle), font: ctx.font });
    },
    closePath() {},
    fillRect(x, y, w, h) {
      ops.push({ op: "fillRect", args: [x, y, w, h], fill: String(ctx.fillStyle), font: ctx.font });
    },
    fillText(text, x, y) {
      ops.push({ op: "fillText", args: [text, x, y], fill: String(ctx.fillStyle), font: ctx.font });
    },
    measureText() {
      return { fontBoundingBoxAscent: 0, fontBoundingBoxDescent: 0 };
    },
  };
  return { surface: { width: 0, height: 0, getContext: () => ctx }, ops };
}

const SETTINGS: PaintSettings = {
  fontFamily: "mono",
  pxPerMm: K,
  selection: { start: 0, end: 0, focused: false },
  overflow: false,
  grid: false,
  chrome: "texture",
};

function paint(text: string, settings: Partial<PaintSettings> = {}, lens: LensId = "ink", plane?: PagePlane) {
  const { surface, ops } = recording();
  const result = paintPage(surface, pageModel(text, T, lens, plane), { ...SETTINGS, ...settings });
  return { ops, result, surface };
}

const cell = (row: number, col: number) => ({
  x: (T.marginX + col * T.cellW) * K,
  y: (T.marginY + row * T.cellH) * K,
});
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const fills = (ops: Op[], fill: string) => ops.filter((o) => o.op === "fillRect" && o.fill === fill);

test("the model needs no analysis, and agrees with it", () => {
  for (const text of [WELCOME, INCIDENT_JSON, INCIDENT_NARRATIVE, `${WELCOME}\n${WELCOME}`, ""]) {
    const model = pageModel(text, T, "structure");
    const analysis = analyze(text, T);
    assert.deepEqual(model.rows, analysis.layout.rows);
    assert.deepEqual(model.lineKinds, analysis.layout.lineKinds);
    assert.equal(model.overflow, analysis.metrics.overflow);
    assert.equal(model.styles.length, text.length);
  }
});

test("a selection highlights exactly its cells on each row, on the texture only", () => {
  const text = "abcdef\nghijkl";
  const { ops } = paint(text, { selection: { start: 2, end: 9, focused: true } });
  const rects = fills(ops, PAINT_THEME.selection).map((o) => o.args);
  assert.equal(rects.length, 2);
  const [first, second] = rects;
  assert.ok(first && second);
  const c = T.cellW * K;
  assert.ok(
    near(Number(first[0]), cell(0, 2).x) && near(Number(first[1]), cell(0, 2).y) && near(Number(first[2]), 4 * c),
  );
  assert.ok(
    near(Number(second[0]), cell(1, 0).x) && near(Number(second[1]), cell(1, 0).y) && near(Number(second[2]), 2 * c),
  );

  // The textarea draws the selection in flat rendering, and an unfocused sheet shows none.
  assert.equal(
    fills(paint(text, { selection: { start: 2, end: 9, focused: true }, chrome: "flat" }).ops, PAINT_THEME.selection)
      .length,
    0,
  );
  assert.equal(
    fills(paint(text, { selection: { start: 2, end: 9, focused: false } }).ops, PAINT_THEME.selection).length,
    0,
  );
});

test("the caret is a bar at its cell, only when collapsed, focused, and on the page", () => {
  const caret = (text: string, at: number) =>
    fills(paint(text, { selection: { start: at, end: at, focused: true } }).ops, PAINT_THEME.ink).filter(
      (o) => o.op === "fillRect",
    );
  const [bar] = caret("abcdef", 3);
  assert.ok(bar);
  assert.ok(near(Number(bar.args[0]), cell(0, 3).x - K * 0.12));
  assert.equal(caret("abcdef", 3).length, 1);
  const tall = Array.from({ length: 70 }, (_, i) => `line ${i}`).join("\n");
  assert.equal(caret(tall, tall.length).length, 0, "a caret past the page isn't drawn");
  assert.equal(
    fills(paint("abcdef", { selection: { start: 3, end: 3, focused: true }, chrome: "flat" }).ops, PAINT_THEME.ink)
      .length,
    0,
  );
});

test("overflow rows: painted into a hatched zone in flat rendering, left off the texture", () => {
  const text = Array.from({ length: 65 }, (_, i) => `row ${i + 1}`).join("\n");
  const flat = paint(text, { overflow: true, chrome: "flat" });
  assert.ok(flat.result.heightMm > PAPER_H, "the flat sheet grows to hold the extra rows");
  assert.equal(fills(flat.ops, PAINT_THEME.overflowWash).length, 1);
  const zoneTop = cell(T.rows, 0).y;
  assert.ok(fills(flat.ops, PAINT_THEME.overflowWash).every((o) => near(Number(o.args[1]), zoneTop)));
  assert.ok(flat.ops.some((o) => o.op === "fillText" && o.args[0] === "▼ 5 rows over the page"));
  assert.ok(
    flat.ops.some((o) => o.op === "fillText" && Number(o.args[2]) > zoneTop),
    "rows past the page are drawn",
  );

  const texture = paint(text);
  assert.equal(texture.result.heightMm, PAPER_H);
  assert.equal(fills(texture.ops, PAINT_THEME.overflowWash).length, 0);
  assert.ok(texture.ops.some((o) => o.op === "fillText" && o.args[0] === "▼ 5 rows over the page"));
  const lastPageRow = cell(T.rows, 0).y;
  assert.ok(
    !texture.ops.some((o) => o.op === "fillText" && String(o.args[0]).length === 1 && Number(o.args[2]) > lastPageRow),
    "no glyph below the page",
  );
});

test("a plane tints each cell by its value, skipping zeros, over the page's rows", () => {
  const text = "plane";
  const cols = T.cols;
  const rows = Math.max(T.rows, layoutRows(text, cols).length);
  const values = new Float32Array(rows * cols);
  values[0] = 1;
  values[cols + 3] = 0.5;
  values[(T.rows - 1) * cols + cols - 1] = 0.25;
  const { ops } = paint(text, {}, "ink", { values, cols });
  const tinted = ops.filter((o) => o.op === "fillRect" && o.fill.startsWith(`rgba(${PALETTE.model.rgb}`));
  assert.deepEqual(
    tinted.map((o) => o.fill),
    [heatFill(1), heatFill(0.5), heatFill(0.25)],
  );
  const [, second, third] = tinted;
  assert.ok(second && third);
  assert.ok(near(Number(second.args[0]), cell(1, 3).x) && near(Number(second.args[1]), cell(1, 3).y));
  assert.ok(near(Number(third.args[0]), cell(T.rows - 1, cols - 1).x));
});

test("lens styles: syntax characters in their color and weight, words dimmed", () => {
  const { ops } = paint('{"a": 1}', {}, "syntax");
  const drawn = ops.filter((o) => o.op === "fillText" && String(o.args[0]).length === 1);
  const brace = drawn.find((o) => o.args[0] === "{");
  const letter = drawn.find((o) => o.args[0] === "a");
  assert.equal(brace?.fill, PAINT_THEME.segments.syntax.color);
  assert.ok(brace?.font.startsWith("600 "));
  assert.equal(letter?.fill, PAINT_THEME.segments.dim.color);
  assert.ok(letter?.font.startsWith("400 "));
  assert.equal(fills(ops, PAINT_THEME.segments.syntax.background ?? "").length, 5, "syntax cells get a wash");
});

test("the Structure lens bands each line by its kind", () => {
  const text = "# Heading\n\nA sentence that carries a relationship between two things.\nkey: value";
  const { ops } = paint(text, {}, "structure");
  assert.equal(fills(ops, PAINT_THEME.bands.heading).length, 1);
  assert.equal(fills(ops, PAINT_THEME.bands.prose).length, 1);
  assert.equal(fills(ops, PAINT_THEME.bands.structured).length, 1);
});

test("the painter and the shadow CSS share the palette's colors", () => {
  assert.equal(PAINT_THEME.paper, PALETTE.paper);
  assert.equal(PAINT_THEME.ink, PALETTE.ink);
  assert.equal(PAINT_THEME.selection, PALETTE.selection);
  for (const color of [PALETTE.paper, PALETTE.ink, PALETTE.selection, PALETTE.faint]) {
    assert.ok(SHEET_STYLE.includes(color), `the shadow CSS uses ${color}`);
  }
});

test("print rows: page rows only, positioned on the grid", () => {
  const text = `${"x".repeat(170)}\n${Array.from({ length: 70 }, (_, i) => `line ${i}`).join("\n")}`;
  const out = printRows(layoutRows(text, T.cols), text, T);
  assert.equal(out.length, T.rows);
  assert.deepEqual(
    out.slice(0, 3).map((r) => r.text.length),
    [80, 80, 10],
  );
  assert.ok(Math.abs((out[1]?.topMm ?? 0) - (T.marginY + T.cellH)) < 1e-9);
});

test("model lens tint: none at 0, proportional, strongest at 1, clamped", () => {
  assert.equal(heatFill(0), null);
  assert.equal(heatFill(-1), null);
  assert.equal(heatFill(Number.NaN), null);
  const alpha = (fill: string | null) => Number(fill?.match(/, ([\d.]+)\)$/)?.[1]);
  assert.equal(alpha(heatFill(1)), HEAT_MAX_ALPHA);
  assert.equal(alpha(heatFill(2)), HEAT_MAX_ALPHA);
  assert.ok(Math.abs(alpha(heatFill(0.5)) - HEAT_MAX_ALPHA / 2) < 1e-4);
});

/** Paint `text` with row marks, a marks mode, highlights, and a lens on one row. */
function paintMarked(
  text: string,
  marks: PaintMarks | undefined,
  mode: MarksMode = "shown",
  options: { lens?: LensId; lensRow?: number; highlights?: { start: number; end: number }[] } = {},
) {
  const { surface, ops } = recording();
  const model = withMarks(
    pageModel(text, T, options.lens ?? "ink", undefined, options.lensRow ?? -1),
    marks,
    mode,
    options.highlights ?? [],
  );
  paintPage(surface, model, SETTINGS);
  return ops;
}

const JADE = PALETTE.deco.jade;
const rowMarks = (n: number, at: Record<number, { color?: string; finding?: 0 | 1 | 2; ring?: boolean }> = {}) =>
  Array.from({ length: n }, (_, i) => ({
    color: at[i]?.color ?? PALETTE.deco.pewter,
    finding: at[i]?.finding ?? 0,
    ring: at[i]?.ring,
  }));

test("marks: a row's bar takes its mark's color, and a warning draws a brass lozenge", () => {
  const text = "one line\nsecond line\nthird line";
  const ops = paintMarked(text, { rows: rowMarks(60, { 1: { color: JADE }, 2: { finding: 2 } }), page: null });
  const g = markGeometry(T);
  const jade = fills(ops, JADE);
  assert.equal(jade.length, 1);
  assert.ok(near(Number(jade[0]?.args[0]), g.x * K), "the bar starts at the marks' column");
  assert.ok(Number(jade[0]?.args[1]) > cell(1, 0).y && Number(jade[0]?.args[1]) < cell(2, 0).y, "row 2's bar");
  const lozenges = ops.filter((o) => o.op === "fill");
  assert.deepEqual(
    lozenges.map((o) => o.fill),
    [PALETTE.deco.brass],
  );
});

test("marks: with none set, every used row's bar is the gauge's gray", () => {
  const ops = paintMarked("short\nshort too", undefined);
  assert.equal(fills(ops, PAINT_THEME.gauge.normal).length, 2);
  assert.equal(ops.filter((o) => o.op === "fill").length, 0, "no lozenges");
});

test("marks: muted draws every bar and lozenge in pewter at 45%, keeping their lengths", () => {
  const text = "one line\nsecond line";
  const shown = paintMarked(text, { rows: rowMarks(60, { 0: { color: JADE, finding: 1 } }), page: null });
  const muted = paintMarked(text, { rows: rowMarks(60, { 0: { color: JADE, finding: 1 } }), page: null }, "muted");
  assert.equal(fills(muted, JADE).length, 0);
  const mutedBars = fills(muted, PALETTE.deco.muted);
  assert.equal(mutedBars.length, 2);
  assert.equal(mutedBars[0]?.args[2], fills(shown, JADE)[0]?.args[2], "same length");
  assert.deepEqual(
    muted.filter((o) => o.op === "fill").map((o) => o.fill),
    [PALETTE.deco.muted],
  );
});

test("marks: hidden draws no row marks, but the page mark stays", () => {
  const marks = {
    rows: rowMarks(60, { 0: { color: JADE, finding: 2 } }),
    page: { color: PALETTE.deco.lapis, finding: 1 as const },
  };
  const ops = paintMarked("one line\nsecond line", marks, "hidden");
  assert.equal(fills(ops, JADE).length, 0);
  const page = fills(ops, PALETTE.deco.lapis);
  assert.equal(page.length, 1, "the page mark's bar");
  assert.ok(Number(page[0]?.args[1]) < T.marginY * K, "above row 1");
  assert.deepEqual(
    ops.filter((o) => o.op === "fill").map((o) => o.fill),
    [PALETTE.deco.pewter],
  );
});

test("marks: a ringed row gets a brass ring", () => {
  const ops = paintMarked("one\ntwo", { rows: rowMarks(60, { 1: { ring: true } }), page: null });
  assert.equal(ops.filter((o) => o.op === "stroke" && o.fill === PALETTE.deco.brass).length, 1);
});

test("lens-row: the lens shows on that row alone, and the others paint as Ink", () => {
  const text = "# Heading\n\nA sentence that carries a relationship between two things.\nkey: value";
  const ops = paintMarked(text, undefined, "shown", { lens: "structure", lensRow: 2 });
  assert.equal(fills(ops, PAINT_THEME.bands.prose).length, 1);
  assert.equal(fills(ops, PAINT_THEME.bands.heading).length, 0);
  assert.equal(fills(ops, PAINT_THEME.bands.structured).length, 0);
  const model = pageModel('{"a": 1}\n{"b": 2}', T, "syntax", undefined, 1);
  assert.ok(
    model.styles.slice(0, 8).every((s) => s === undefined),
    "row 1 is plain",
  );
  assert.ok(
    model.styles.slice(9).some((s) => s !== undefined),
    "row 2 shows the lens",
  );
});

test("highlights: each span is washed under the glyphs, in any lens", () => {
  const text = "rollout one, rollout two";
  const ops = paintMarked(text, undefined, "shown", {
    lens: "structure",
    highlights: [
      { start: 0, end: 7 },
      { start: 13, end: 20 },
    ],
  });
  const washes = fills(ops, PALETTE.deco.highlight);
  assert.equal(washes.length, 2);
  assert.ok(near(Number(washes[1]?.args[0]), cell(0, 13).x));
  assert.ok(near(Number(washes[1]?.args[2]), 7 * T.cellW * K));
});

test("markAt: the marks' column hits a row's mark, above row 1 the page mark, elsewhere nothing", () => {
  const g = markGeometry(T);
  const x = g.x + g.track / 2;
  assert.deepEqual(markAt(x, T.marginY + 5.5 * T.cellH, T, 60), { target: "row", row: 5 });
  assert.deepEqual(markAt(x, g.pageY, T, 60), { target: "page" });
  assert.equal(markAt(T.marginX + 10, T.marginY + 5.5 * T.cellH, T, 60), null, "the text isn't a mark");
  assert.equal(markAt(x, T.marginY + 70 * T.cellH, T, 60), null, "past the rows laid out");
  assert.ok(g.right <= T.paperW, "the marks fit inside the paper");
});

const FOCUS_TEXT =
  "Where it stands.\nrate_limits.enabled is on for 50% of API keys.\nOne problem: retries ignore Retry-After.\n";

test("a strip's canvas is its run's region at the requested cell height", () => {
  const region = slotRegion(T, [1, 1], 47);
  const model = withSlots(pageModel(FOCUS_TEXT, T, "ink"), [region]);
  const cellPx = 24;
  const { surface, ops } = recording();
  paintStrip(surface, model, region, { ...SETTINGS, pxPerMm: cellPx / T.cellH });
  const k = cellPx / T.cellH;
  assert.equal(surface.width, Math.round(region.w * k));
  assert.equal(surface.height, Math.round(region.h * k));
  // Row 1's glyphs land inside the strip; row 0's and row 2's fall off it.
  const texts = ops.filter((o) => o.op === "fillText");
  const inside = texts.filter((o) => {
    const y = Number(o.args[2]);
    return y >= 0 && y <= surface.height;
  });
  assert.ok(inside.length > 0, "row 1's text is painted");
  assert.ok(inside.every((o) => String(o.args[0]).length > 0));
  assert.ok(!ops.some((o) => o.op === "fillRect" && o.fill === PAINT_THEME.slot.fill), "a strip paints no hollow");
});

test("a lens on the focused row shows in its strip", () => {
  const model = pageModel(FOCUS_TEXT, T, "structure", undefined, 1);
  const region = slotRegion(T, [1, 1], 47);
  const { surface, ops } = recording();
  paintStrip(surface, model, region, { ...SETTINGS, pxPerMm: 6 });
  const bands = ops.filter((o) => o.op === "fillRect" && Object.values(PAINT_THEME.bands).includes(o.fill as never));
  assert.equal(bands.length, 1, "the focused row's band");
  const y = Number(bands[0]?.args[1]);
  assert.ok(y >= 0 && y < surface.height);
});

test("a slot darkens its rows' band on the page, and no other rows", () => {
  const region = slotRegion(T, [1, 1], 47);
  const model = withSlots(pageModel(FOCUS_TEXT, T, "ink"), [region]);
  const { surface, ops } = recording();
  paintPage(surface, model, SETTINGS);
  const hollow = fills(ops, PAINT_THEME.slot.fill);
  assert.equal(hollow.length, 1);
  const [x, y, w, h] = (hollow[0]?.args ?? []).map(Number);
  assert.ok(near(x ?? 0, region.x * K) && near(y ?? 0, region.y * K));
  assert.ok(near(w ?? 0, region.w * K) && near(h ?? 0, region.h * K));
  // It stays within row 1's band, with a little paper around it.
  assert.ok((y ?? 0) > cell(0, 0).y && (y ?? 0) + (h ?? 0) < cell(2, 0).y + T.cellH * K);
  assert.ok(fills(ops, PAINT_THEME.slot.edge).every((o) => Number(o.args[1]) === y));
});
