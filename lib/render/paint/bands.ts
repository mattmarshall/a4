/** Whole-cell tints under the text: the Structure lens's line bands, and a model plane's cells. */

import type { PaintFrame } from "./frame.ts";
import type { PageModel } from "./model.ts";
import type { Paint2D } from "./paint2d.ts";
import type { PaintTheme } from "./theme.ts";

/** Whether row `i` shows the lens: every row, or only the model's lens row. */
const lensOn = (model: PageModel, i: number) => model.lensRow < 0 || model.lensRow === i;

/** The Structure lens: a band behind each prose, structured, or heading row. */
export function paintBands(ctx: Paint2D, model: PageModel, theme: PaintTheme, f: PaintFrame): void {
  if (model.lens !== "structure") return;
  const { spec, rows, lineKinds } = model;
  for (let i = 0; i < f.rowsShown; i++) {
    if (!lensOn(model, i)) continue;
    const row = rows[i];
    const kind = row ? lineKinds[row.line] : undefined;
    if (kind === undefined || kind === "blank") continue;
    ctx.fillStyle = theme.bands[kind];
    ctx.fillRect(f.left, f.top + i * f.ch, spec.cols * f.cw, f.ch);
  }
}

/**
 * A model plane: each cell tinted by its value. A plane covers the whole grid,
 * not just rows that hold text, so every painted row is tinted (the page,
 * plus overflow rows when they are painted).
 */
export function paintPlane(ctx: Paint2D, model: PageModel, theme: PaintTheme, f: PaintFrame): void {
  const { plane, spec } = model;
  if (!plane) return;
  const { values, cols } = plane;
  const planeRows = Math.min(
    Math.floor(values.length / cols),
    f.overflow ? Math.max(spec.rows, f.rowsShown) : spec.rows,
  );
  for (let i = 0; i < planeRows; i++) {
    if (!lensOn(model, i)) continue;
    for (let c = 0; c < Math.min(cols, spec.cols); c++) {
      const fill = theme.plane(values[i * cols + c] ?? 0);
      if (!fill) continue;
      ctx.fillStyle = fill;
      ctx.fillRect(f.left + c * f.cw, f.top + i * f.ch, f.cw, f.ch);
    }
  }
}

/** Highlighted spans (a marked word): the desk style's highlight under each cell, in any lens. */
export function paintHighlights(ctx: Paint2D, model: PageModel, theme: PaintTheme, f: PaintFrame): void {
  if (!model.highlights.length) return;
  ctx.fillStyle = theme.marks.highlight;
  for (let i = 0; i < f.rowsShown; i++) {
    const row = model.rows[i];
    if (!row) continue;
    for (const h of model.highlights) {
      const start = Math.max(h.start, row.start);
      const end = Math.min(h.end, row.end);
      if (end <= start) continue;
      ctx.fillRect(f.left + (start - row.start) * f.cw, f.top + i * f.ch, (end - start) * f.cw, f.ch);
    }
  }
}
