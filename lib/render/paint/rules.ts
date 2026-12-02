/** The page's furniture: the cell grid, the rulers and row numbers, and the margin marks. */

import { rowsUsed, type PageSpec } from "../../page/index.ts";
import type { PaintFrame } from "./frame.ts";
import type { PageModel } from "./model.ts";
import type { Paint2D } from "./paint2d.ts";
import type { PaintTheme } from "./theme.ts";

/** The cell grid over the page's rows, when asked for. */
export function paintGrid(ctx: Paint2D, model: PageModel, theme: PaintTheme, f: PaintFrame): void {
  if (!f.grid) return;
  const { spec } = model;
  const { left, top, cw, ch } = f;
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = Math.max(1, 0.08 * f.k);
  ctx.beginPath();
  for (let c = 0; c <= spec.cols; c++) {
    ctx.moveTo(left + c * cw, top);
    ctx.lineTo(left + c * cw, top + spec.rows * ch);
  }
  for (let r = 0; r <= spec.rows; r++) {
    ctx.moveTo(left, top + r * ch);
    ctx.lineTo(left + spec.cols * cw, top + r * ch);
  }
  ctx.stroke();
}

/** Column ticks every 5 (numbered every 10) and row numbers 1, 5, 10, …. */
export function paintRulers(ctx: Paint2D, model: PageModel, theme: PaintTheme, f: PaintFrame): void {
  const { spec } = model;
  const { k, left, top, cw, ch } = f;
  ctx.fillStyle = theme.ruler;
  ctx.font = `400 ${2.1 * k}px ${f.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (let c = 5; c <= spec.cols; c += 5) {
    const x = left + (c - 0.5) * cw;
    const major = c % 10 === 0;
    ctx.fillRect(x - k * 0.13, top - 0.5 * k - (major ? 1.8 : 1) * k, Math.max(1, k * 0.26), (major ? 1.8 : 1) * k);
    if (major) ctx.fillText(String(c), x, top - 0.5 * k - 2.1 * k);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const r of [1, ...Array.from({ length: Math.floor(spec.rows / 5) }, (_, i) => (i + 1) * 5)]) {
    ctx.fillText(String(r), left - 2 * k, top + (r - 0.5) * ch);
  }
}

/** A gauge bar's fill: red past the page, darker when the row is nearly full. */
function gaugeFill(theme: PaintTheme, overPage: boolean, frac: number): string {
  if (overPage) return theme.gauge.over;
  return frac >= 0.85 ? theme.gauge.full : theme.gauge.normal;
}

/**
 * Where the margin marks sit, in mm (margin-marks spec): a column right of
 * the text, each row's track, the lozenge after it, and the page mark above
 * row 1. The painter scales it; the element hit-tests against it.
 */
export interface MarkGeometry {
  /** The track's left edge, and its length. */
  readonly x: number;
  readonly track: number;
  /** The lozenge's center, and half its diagonal. */
  readonly lozengeX: number;
  readonly lozenge: number;
  /** The page mark's vertical center. */
  readonly pageY: number;
  /** The right edge of the marks' hit area. */
  readonly right: number;
}

export function markGeometry(spec: PageSpec): MarkGeometry {
  const x = spec.marginX + spec.cols * spec.cellW + 2;
  const track = Math.max(2, Math.min(10, spec.marginX - 6));
  const lozenge = Math.min(0.75, spec.cellH * 0.22);
  const lozengeX = x + track + 0.6 + lozenge;
  return { x, track, lozengeX, lozenge, pageY: spec.marginY - 2.2, right: lozengeX + lozenge + 0.6 };
}

/** What a point on the paper (mm) is over: a row's mark, the page mark, or neither. */
export function markAt(
  x: number,
  y: number,
  spec: PageSpec,
  rowsLaidOut: number,
): { readonly target: "row"; readonly row: number } | { readonly target: "page" } | null {
  const g = markGeometry(spec);
  if (x < g.x - 0.5 || x > g.right) return null;
  if (y >= g.pageY - 1.6 && y < spec.marginY - 0.4) return { target: "page" };
  const row = Math.floor((y - spec.marginY) / spec.cellH);
  if (row < 0 || row >= rowsLaidOut) return null;
  return { target: "row", row };
}

/** A finding's lozenge color: pewter when muted, brass for a warning, pewter for a note. */
function lozengeFill(theme: PaintTheme, muted: boolean, level: 1 | 2): string {
  if (muted) return theme.marks.muted;
  return level === 2 ? theme.marks.warning : theme.marks.note;
}

/** A finding's lozenge: a diamond centered at (x, y), `h` from center to tip. */
function lozenge(ctx: Paint2D, x: number, y: number, h: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + h, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - h, y);
  ctx.closePath();
  ctx.fill();
}

/**
 * The right margin's marks: per row, a bar as long as the row's ink, colored
 * by the row marks set on the sheet (gray with none), the overflow color past
 * the page, a lozenge for a finding, and a brass ring around a ringed row.
 * Above row 1, the page mark. Muted draws everything in pewter at 45%; Hidden
 * draws only the page mark.
 */
/** How much thicker the mark under the pointer is drawn. */
const HOT = 1.8;

export function paintMarks(ctx: Paint2D, model: PageModel, theme: PaintTheme, f: PaintFrame): void {
  const { spec, rows, marks, marksMode } = model;
  const { k, top, ch } = f;
  const g = markGeometry(spec);
  const muted = marksMode === "muted";
  const x = g.x * k;
  const barH = ch * 0.42;
  if (marksMode !== "hidden") {
    for (let i = 0; i < f.rowsShown; i++) {
      const row = rows[i];
      if (!row || row.ink === 0) continue;
      const frac = Math.min(1, row.ink / spec.cols);
      const over = i >= spec.rows;
      const mark = marks?.rows[i];
      let color = over ? theme.gauge.over : (mark?.color ?? gaugeFill(theme, false, frac));
      if (muted) color = theme.marks.muted;
      const y = top + i * ch + ch * 0.29;
      ctx.fillStyle = color;
      // The mark under the pointer thickens at once (line-focus spec).
      const hot = i === model.hotRow ? HOT : 1;
      ctx.fillRect(x, y - (barH * (hot - 1)) / 2, g.track * k * frac, barH * hot);
      if (mark?.ring) {
        ctx.strokeStyle = theme.marks.ring;
        ctx.lineWidth = Math.max(1, 0.25 * k);
        ctx.beginPath();
        ctx.rect(x - 0.5 * k, y - 0.5 * k, (g.track + 1) * k, barH + k);
        ctx.stroke();
      }
      const finding = mark?.finding ?? 0;
      if (finding) {
        const fill = lozengeFill(theme, muted, finding);
        lozenge(ctx, g.lozengeX * k, top + (i + 0.5) * ch, g.lozenge * k, fill);
      }
    }
  }
  const page = marks?.page;
  if (!page) return;
  const used = Math.min(1, rowsUsed(rows) / spec.rows);
  const cy = g.pageY * k;
  ctx.fillStyle = muted ? theme.marks.muted : page.color;
  ctx.fillRect(x, cy - barH / 2, g.track * k * used, barH);
  if (page.finding) {
    const fill = lozengeFill(theme, muted, page.finding);
    lozenge(ctx, g.lozengeX * k, cy, g.lozenge * k, fill);
  }
}
