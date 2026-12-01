/**
 * Checking margin marks set on a sheet (setMarks): one row mark per row of
 * the text's grid, the page's rows or more when the text runs past them.
 * DOM-free, so Node tests it.
 */

import { layoutRows, type PageSpec } from "../../page/index.ts";
import type { PaintMarks } from "../paint/model.ts";
import type { A4Marks } from "./contract.ts";

/** Rows in `text`'s grid on `spec`. */
export function marksRowCount(text: string, spec: PageSpec): number {
  return Math.max(spec.rows, layoutRows(text, spec.cols).length);
}

/** The painter's copy of `marks`; throws RangeError for the wrong number of rows or a bad finding. */
export function toPaintMarks(marks: A4Marks, spec: PageSpec): PaintMarks {
  const expected = marksRowCount(marks.text, spec);
  if (!Array.isArray(marks.rows) || marks.rows.length !== expected) {
    throw new RangeError(`Marks have ${marks.rows?.length ?? 0} rows; their text's grid has ${expected}.`);
  }
  const finding = (f: unknown): 0 | 1 | 2 => {
    if (f === 0 || f === 1 || f === 2) return f;
    throw new RangeError(`A mark's finding is 0, 1, or 2, not ${String(f)}.`);
  };
  const rows = marks.rows.map((r) => ({ color: String(r.color), finding: finding(r.finding), ring: Boolean(r.ring) }));
  const page = marks.page ? { color: String(marks.page.color), finding: finding(marks.page.finding) } : null;
  return { rows, page };
}
