/**
 * What the painter draws: the page's rows and line kinds, the active lens's
 * style for each character, and a model plane. Built from the text without
 * the full analysis (no metrics or verdict), so the element paints without
 * running `analyze()`.
 */

import { pageLayout, segmentsFor, type LineKind, type SegmentStyle } from "../../analysis/index.ts";
import { rowsUsed, type LensId, type PageSpec, type VisualRow } from "../../page/index.ts";

/** A model lens's values: one in [0, 1] per cell, row-major, `cols` wide. */
export interface PagePlane {
  readonly values: Float32Array;
  readonly cols: number;
}

/** A row's margin mark (margin-marks spec): its color, its finding (0 none, 1 note, 2 warning), and a ring. */
interface PaintRowMark {
  readonly color: string;
  readonly finding: 0 | 1 | 2;
  readonly ring?: boolean | undefined;
}

/** The marks the margin draws: one per row of the text's grid, and the page mark. */
export interface PaintMarks {
  readonly rows: readonly PaintRowMark[];
  readonly page: { readonly color: string; readonly finding: 0 | 1 | 2 } | null;
}

/** How the margin draws its marks. */
export type MarksMode = "shown" | "muted" | "hidden";

/** A focused run of rows' slot on the page (line-focus spec), in mm from the paper's top-left. */
export interface PaintSlot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A span of the text to highlight, as character offsets. */
export interface PaintHighlight {
  readonly start: number;
  readonly end: number;
}

export interface PageModel {
  readonly text: string;
  readonly spec: PageSpec;
  /** The text's visual rows on `spec`, including any past the page. */
  readonly rows: readonly VisualRow[];
  /** One kind per logical line. */
  readonly lineKinds: readonly LineKind[];
  /** Rows that hold text past the page's last row (0 when it fits). */
  readonly overflow: number;
  readonly lens: LensId;
  /** The lens's style for each character of `text` (undefined: plain ink). */
  readonly styles: readonly (SegmentStyle | undefined)[];
  /** The model lens shown, if any. */
  readonly plane: PagePlane | undefined;
  /** The row the lens (and the plane) is limited to, or -1 for every row. */
  readonly lensRow: number;
  /** The row marks set for this text, or undefined for the gray gauge. */
  readonly marks: PaintMarks | undefined;
  readonly marksMode: MarksMode;
  /** Highlighted spans of this text. */
  readonly highlights: readonly PaintHighlight[];
  /** The slots of the rows lifted into focus, drawn as shallow hollows. */
  readonly slots: readonly PaintSlot[];
}

/** Each character's segment style, from the lens's segments. */
function charStyles(
  lens: LensId,
  text: string,
  source: Parameters<typeof segmentsFor>[2],
): (SegmentStyle | undefined)[] {
  const styles: (SegmentStyle | undefined)[] = new Array(text.length);
  let offset = 0;
  for (const seg of segmentsFor(lens, text, source)) {
    for (let i = 0; i < seg.text.length; i++) styles[offset + i] = seg.style;
    offset += seg.text.length;
  }
  return styles;
}

export function pageModel(text: string, spec: PageSpec, lens: LensId, plane?: PagePlane, lensRow = -1): PageModel {
  const layout = pageLayout(text, spec);
  const styles = charStyles(lens, text, { layout });
  // A lens on one row: every other character paints as Ink.
  const only = lensRow >= 0 ? layout.rows[lensRow] : undefined;
  if (lensRow >= 0) {
    for (let i = 0; i < styles.length; i++) {
      if (!only || i < only.start || i >= only.end) styles[i] = undefined;
    }
  }
  return {
    text,
    spec,
    rows: layout.rows,
    lineKinds: layout.lineKinds,
    overflow: Math.max(0, rowsUsed(layout.rows) - spec.rows),
    lens,
    styles,
    plane,
    lensRow,
    marks: undefined,
    marksMode: "shown",
    highlights: [],
    slots: [],
  };
}

/** The same page with another plane (the layout and styles are reused). */
export function withPlane(model: PageModel, plane: PagePlane | undefined): PageModel {
  return model.plane === plane ? model : { ...model, plane };
}

/** The same page with other marks, mode, and highlights (the layout and styles are reused). */
export function withMarks(
  model: PageModel,
  marks: PaintMarks | undefined,
  marksMode: MarksMode,
  highlights: readonly PaintHighlight[],
): PageModel {
  if (model.marks === marks && model.marksMode === marksMode && model.highlights === highlights) return model;
  return { ...model, marks, marksMode, highlights };
}

/** The same page with other focus slots (the layout and styles are reused). */
export function withSlots(model: PageModel, slots: readonly PaintSlot[]): PageModel {
  return model.slots === slots ? model : { ...model, slots };
}
