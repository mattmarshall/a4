/**
 * The line focus's painting (line-focus spec): the hollow a lifted run of
 * rows leaves on the page, and the strip itself, painted at its own size by
 * the page's own layers so it reads exactly as the row does (its lens,
 * highlights, caret, and selection), only sharper. The strip leaves out the
 * page's furniture: the rulers, the marks, and the overflow zone.
 */

import { paintBands, paintHighlights, paintPlane } from "./bands.ts";
import { paintFrame, type PaintFrame, type PaintSettings } from "./frame.ts";
import { paintGlyphs } from "./glyphs.ts";
import type { PageModel, PaintSlot } from "./model.ts";
import type { Paint2D, PaintSurface } from "./paint2d.ts";
import { paintPaper } from "./paper.ts";
import { paintGrid } from "./rules.ts";
import { paintSegments } from "./segments.ts";
import { paintCaret, paintSelection } from "./selection.ts";
import { PAINT_THEME, type PaintTheme } from "./theme.ts";

/** The share of a slot's height its shaded top edge takes. */
const EDGE = 0.35;

/** Each focused slot as a shallow hollow: a darker fill, shaded along its top edge as if inset. */
export function paintSlots(ctx: Paint2D, model: PageModel, theme: PaintTheme, f: PaintFrame): void {
  if (model.slots.length === 0) return;
  // The paper's origin on this canvas: the grid's corner, less the margins.
  const ox = f.left - model.spec.marginX * f.k;
  const oy = f.top - model.spec.marginY * f.k;
  for (const slot of model.slots) {
    const x = ox + slot.x * f.k;
    const y = oy + slot.y * f.k;
    const w = slot.w * f.k;
    const h = slot.h * f.k;
    ctx.fillStyle = theme.slot.fill;
    ctx.fillRect(x, y, w, h);
    // The inset: three overlapping bands from the top edge, darkest at the top.
    ctx.fillStyle = theme.slot.edge;
    const band = (h * EDGE) / 3;
    for (let i = 1; i <= 3; i++) ctx.fillRect(x, y, w, band * i);
  }
}

/** The page layers a strip paints, in the page's order. */
const STRIP_LAYERS = [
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
 * Paint the region `region` (mm from the paper's top-left) of the page into
 * `canvas`, at `settings.pxPerMm`. The canvas is sized to the region: the
 * page's layers draw as they would on the page, offset so the region fills
 * it, and anything outside falls off the canvas.
 */
export function paintStrip(
  canvas: PaintSurface,
  model: PageModel,
  region: PaintSlot,
  settings: PaintSettings,
  theme: PaintTheme = PAINT_THEME,
): void {
  const page = paintFrame(model, { ...settings, overflow: false });
  const k = settings.pxPerMm;
  const frame: PaintFrame = {
    ...page,
    width: Math.max(1, Math.round(region.w * k)),
    height: Math.max(1, Math.round(region.h * k)),
    heightMm: region.h,
    left: (model.spec.marginX - region.x) * k,
    top: (model.spec.marginY - region.y) * k,
    // Rows past the page aren't drawn on the sheet in 3D, but a strip of one is: paint every row.
    rowsShown: model.rows.length,
  };
  if (canvas.width !== frame.width) canvas.width = frame.width;
  if (canvas.height !== frame.height) canvas.height = frame.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  for (const layer of STRIP_LAYERS) layer(ctx, model, theme, frame);
}
