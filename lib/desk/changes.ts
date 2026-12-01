/**
 * What changed in a letter since the one before it, for the letter view's
 * Show changes: the rows of the newer letter whose line isn't in the older
 * one, and a plane that marks them on the sheet. Whole lines are matched in
 * order (a longest common subsequence), so a line with any edit is marked,
 * and every row it wraps onto is marked with it. Pure: no DOM, no I/O.
 */

import { matchedLines } from "../analysis/match.ts";
import { layoutRows, type PageSpec } from "../page/index.ts";

/** A marked cell's value in the plane: a pale wash, not the hot end of the lens's scale. */
export const CHANGE_MARK = 0.3;

/**
 * The visual rows of `after`, laid out at `cols` columns and counted from 0,
 * whose line has no match in `before`.
 */
export function changedRows(before: string, after: string, cols: number): number[] {
  const matched = matchedLines(before.split("\n"), after.split("\n"));
  const rows: number[] = [];
  layoutRows(after, cols).forEach((row, index) => {
    if (!matched[row.line]) rows.push(index);
  });
  return rows;
}

/**
 * A plane over `after`'s grid on `spec` (one value per cell, `cols` wide and
 * max(page rows, rows laid out) tall) with `CHANGE_MARK` on every cell of the
 * marked rows and 0 elsewhere.
 */
export function changesPlane(
  after: string,
  rows: readonly number[],
  spec: Pick<PageSpec, "cols" | "rows">,
): Float32Array {
  const height = Math.max(spec.rows, layoutRows(after, spec.cols).length);
  const values = new Float32Array(height * spec.cols);
  for (const row of rows) {
    if (row >= 0 && row < height) values.fill(CHANGE_MARK, row * spec.cols, (row + 1) * spec.cols);
  }
  return values;
}
