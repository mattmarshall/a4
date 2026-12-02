/**
 * Painting a run of rows on their own (the element's paintRows, for the line
 * focus's lens): the page's own layers, offset so the rows fill the canvas, so
 * a row reads exactly as it does on the page (its lens, highlights, plane,
 * caret, and selection) at whatever size the lens shows it. The run leaves
 * out the page's furniture: the rulers, the marks, and the overflow zone.
 */

import { paintBands, paintHighlights, paintPlane } from "./bands.ts";
import { paintFrame, type PaintFrame, type PaintSettings } from "./frame.ts";
import { paintGlyphs } from "./glyphs.ts";
import type { PageModel } from "./model.ts";
import type { PaintSurface } from "./paint2d.ts";
import { paintPaper } from "./paper.ts";
import { paintGrid } from "./rules.ts";
import { paintSegments } from "./segments.ts";
import { paintCaret, paintSelection } from "./selection.ts";
import { PAINT_THEME, type PaintTheme } from "./theme.ts";

/** The page layers a run of rows paints, in the page's order. */
const ROW_LAYERS = [
  paintPaper,
  paintGrid,
  paintBands,
  paintPlane,
  paintHighlights,
  paintSelection,
  paintSegments,
  paintGlyphs,
  paintCaret,
] as const;

/**
 * Paint rows `first` to `last` of the page into `canvas`, every column wide,
 * at `settings.pxPerMm`. The canvas is sized to the rows; anything outside
 * them falls off it.
 */
export function paintRows(
  canvas: PaintSurface,
  model: PageModel,
  first: number,
  last: number,
  settings: PaintSettings,
  theme: PaintTheme = PAINT_THEME,
): void {
  const { spec } = model;
  const page = paintFrame(model, { ...settings, overflow: false });
  const k = settings.pxPerMm;
  const w = spec.cols * spec.cellW;
  const h = (last - first + 1) * spec.cellH;
  const frame: PaintFrame = {
    ...page,
    width: Math.max(1, Math.round(w * k)),
    height: Math.max(1, Math.round(h * k)),
    heightMm: h,
    left: 0,
    top: -first * spec.cellH * k,
    // Rows past the page aren't drawn on the sheet in 3D, but the lens shows one: paint every row.
    rowsShown: model.rows.length,
  };
  if (canvas.width !== frame.width) canvas.width = frame.width;
  if (canvas.height !== frame.height) canvas.height = frame.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  for (const layer of ROW_LAYERS) layer(ctx, model, theme, frame);
}
