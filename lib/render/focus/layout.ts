/**
 * Where a focused run of rows lifts to (line-focus spec), decided on screen
 * first so both renderings share it: the run's region of the page (its
 * slot), and the strip's rectangle on the canvas, clear of the slot and
 * large enough to read. The 3D renderer then lifts that rectangle into the
 * scene, and the flat view draws it as it is. DOM-free, so Node tests it.
 */

import { type PageSpec, rowTop } from "../../page/index.ts";

/** The layout's rules, in CSS px unless named otherwise. */
export const STRIP = {
  /** The canvas edge a strip keeps clear of. */
  margin: 16,
  /** The gap between a strip and its slot. */
  gap: 8,
  /** A strip's cells are at least this many times as tall as the slot's on screen... */
  scale: 1.5,
  /** ...and at least this tall. */
  minCell: 16,
  /** A related strip's cells, as a share of the primary's. */
  related: 0.75,
  /** The fewest columns a strip shows. */
  minCols: 8,
} as const;

type Emphasis = "primary" | "related";

/** A run of rows' region of the page, in mm from the paper's top-left: its cells and a little paper around them. */
export interface SlotRegion {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The rows and columns it shows. */
  readonly rows: readonly [first: number, last: number];
  readonly cols: number;
}

/** Paper around the cells: half a cell each side, and a fifth of a row above and below. */
const PAD = { x: 0.5, y: 0.2 } as const;

/**
 * The slot for rows `first` to `last`: as many columns as the widest of
 * those rows uses, at least `STRIP.minCols`, and wide enough for the caret
 * when it's on one of them.
 */
export function slotRegion(
  grid: PageSpec,
  rows: readonly [number, number],
  usedCols: number,
  caretCol: number | null = null,
): SlotRegion {
  const cols = Math.min(grid.cols, Math.max(STRIP.minCols, usedCols, caretCol === null ? 0 : caretCol + 1));
  const [first, last] = rows;
  const padX = grid.cellW * PAD.x;
  const padY = grid.cellH * PAD.y;
  const x = grid.marginX - padX;
  const y = rowTop(grid, first) - padY;
  return {
    x,
    y,
    w: cols * grid.cellW + 2 * padX,
    h: rowTop(grid, last + 1) + padY - y,
    rows: [first, last],
    cols,
  };
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A slot as the screen shows it: its corners in canvas CSS px, top-left, top-right, bottom-right, bottom-left. */
export type ScreenQuad = readonly [Point, Point, Point, Point];

export interface StripRequest {
  readonly emphasis: Emphasis;
  readonly region: SlotRegion;
  readonly slot: ScreenQuad;
  /** The grid's cell height in mm. */
  readonly cellH: number;
}

export interface StripRect {
  /** Left, top, width, and height on the canvas, in CSS px. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** One cell's height on screen, in CSS px. */
  readonly cellPx: number;
  /** Whether it sits below its slot (its caption goes above it). */
  readonly below: boolean;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The slot's bounding box on screen. */
export function quadBox(q: ScreenQuad): Box {
  const xs = q.map((p) => p.x);
  const ys = q.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** How far `a` and `b` overlap, as an area (0 when apart). */
function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** One cell's height on screen for a slot, from its left and right edges. */
function slotCellPx(r: StripRequest): number {
  const [tl, tr, br, bl] = r.slot;
  const edge = (dist(tl, bl) + dist(tr, br)) / 2;
  return (edge / r.region.h) * r.cellH;
}

/** The size a strip wants: its cell height, and its width and height on screen. */
function wantedSize(r: StripRequest, primaryCell: number | null, canvas: { w: number; h: number }) {
  const own = Math.max(STRIP.scale * slotCellPx(r), STRIP.minCell);
  let cellPx = r.emphasis === "related" ? (primaryCell ?? own) * STRIP.related : own;
  // Fit the canvas's width, less the margins.
  const pxPerMm = cellPx / r.cellH;
  const maxW = canvas.w - 2 * STRIP.margin;
  if (r.region.w * pxPerMm > maxW) cellPx *= maxW / (r.region.w * pxPerMm);
  const k = cellPx / r.cellH;
  return { cellPx, w: r.region.w * k, h: r.region.h * k };
}

/** The strip above (or below) its slot at `size`, centered on the slot and kept inside the canvas. */
function placed(slot: Box, size: { w: number; h: number }, below: boolean, canvas: { w: number }): Box {
  const x = clamp(slot.x + slot.w / 2 - size.w / 2, STRIP.margin, canvas.w - STRIP.margin - size.w);
  const y = below ? slot.y + slot.h + STRIP.gap : slot.y - STRIP.gap - size.h;
  return { x, y, w: size.w, h: size.h };
}

/**
 * Lay out each focus's strip on a canvas of `canvas` CSS px. A strip sits
 * above its slot when it fits there, otherwise below; when it fits neither,
 * it shrinks to fit the roomier side. A related strip also keeps clear of
 * the primary strip and its slot. No strip covers its own slot.
 */
export function stripLayout(canvas: { w: number; h: number }, requests: readonly StripRequest[]): StripRect[] {
  const primary = requests.find((r) => r.emphasis === "primary");
  const primaryCell = primary ? wantedSize(primary, null, canvas).cellPx : null;
  const taken: Box[] = [];
  const out: StripRect[] = new Array(requests.length);
  // The primary first, so related strips can keep clear of it.
  const order = requests.map((_, i) => i).sort((a, b) => rank(requests[a]) - rank(requests[b]));
  for (const i of order) {
    const r = requests[i] as StripRequest;
    const slot = quadBox(r.slot);
    let size = wantedSize(r, primaryCell, canvas);
    const above = slot.y - STRIP.gap - STRIP.margin;
    const below = canvas.h - STRIP.margin - (slot.y + slot.h + STRIP.gap);
    if (size.h > Math.max(above, below)) {
      // Too tall for either side (a block, or a cramped canvas): shrink to the roomier one.
      const k = Math.max(above, below, 1) / size.h;
      size = { cellPx: size.cellPx * k, w: size.w * k, h: size.h * k };
    }
    const candidates: { box: Box; below: boolean }[] = [];
    if (size.h <= above) candidates.push({ box: placed(slot, size, false, canvas), below: false });
    if (size.h <= below) candidates.push({ box: placed(slot, size, true, canvas), below: true });
    if (candidates.length === 0) {
      const down = below >= above;
      candidates.push({ box: placed(slot, size, down, canvas), below: down });
    }
    // Further out, for a related strip crowded by the primary: just past each thing already placed.
    const own = candidates[0]?.box ?? placed(slot, size, false, canvas);
    const inside = (b: Box) => b.y >= STRIP.margin && b.y + b.h <= canvas.h - STRIP.margin;
    for (const t of taken) {
      const up = { ...own, y: t.y - STRIP.gap - size.h };
      const down = { ...own, y: t.y + t.h + STRIP.gap };
      if (inside(up) && up.y + up.h <= slot.y) candidates.push({ box: up, below: false });
      if (inside(down) && down.y >= slot.y + slot.h) candidates.push({ box: down, below: true });
    }
    // The nearest candidate clear of its slot and what's taken (above, on a tie); otherwise the one that overlaps least.
    const blocked = [...taken, slot];
    const near = (c: { box: Box }) => Math.abs(c.box.y + c.box.h / 2 - (slot.y + slot.h / 2));
    const cost = (c: { box: Box }) => blocked.reduce((sum, t) => sum + overlapArea(c.box, t), 0);
    const clear = candidates.filter((c) => !blocked.some((t) => overlaps(c.box, t)));
    const best =
      clear.length > 0
        ? clear.reduce((a, b) => (near(b) < near(a) - 0.5 ? b : a))
        : candidates.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    taken.push(best.box, slot);
    out[i] = { ...best.box, cellPx: size.cellPx, below: best.below };
  }
  return out;
}

const rank = (r: StripRequest | undefined) => (r?.emphasis === "primary" ? 0 : 1);
