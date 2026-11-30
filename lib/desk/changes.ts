/**
 * What changed in a letter since the one before it, for the letter view's
 * Show changes: the rows of the newer letter whose line isn't in the older
 * one, and a plane that marks them on the sheet. Whole lines are matched in
 * order (a longest common subsequence), so a line with any edit is marked,
 * and every row it wraps onto is marked with it. Pure: no DOM, no I/O.
 */

import { layoutRows, type PageSpec } from "../page/index.ts";

/** A marked cell's value in the plane: a pale wash, not the hot end of the lens's scale. */
export const CHANGE_MARK = 0.3;

/** Which lines of `after` have a match in `before`, by a longest common subsequence of whole lines. */
function matchedLines(before: readonly string[], after: readonly string[]): boolean[] {
  const matched = new Array<boolean>(after.length).fill(false);
  // Lines shared at the start and the end match without the table.
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) {
    matched[head] = true;
    head++;
  }
  let tail = 0;
  while (
    tail < before.length - head &&
    tail < after.length - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    matched[after.length - 1 - tail] = true;
    tail++;
  }
  const b = before.slice(head, before.length - tail);
  const a = after.slice(head, after.length - tail);
  if (!b.length || !a.length) return matched;

  // lengths[i * w + j]: the longest common subsequence of b[i..] and a[j..].
  const w = a.length + 1;
  const lengths = new Uint32Array((b.length + 1) * w);
  for (let i = b.length - 1; i >= 0; i--) {
    for (let j = a.length - 1; j >= 0; j--) {
      lengths[i * w + j] =
        b[i] === a[j]
          ? (lengths[(i + 1) * w + j + 1] ?? 0) + 1
          : Math.max(lengths[(i + 1) * w + j] ?? 0, lengths[i * w + j + 1] ?? 0);
    }
  }
  let i = 0;
  let j = 0;
  while (i < b.length && j < a.length) {
    if (b[i] === a[j]) {
      matched[head + j] = true;
      i++;
      j++;
    } else if ((lengths[(i + 1) * w + j] ?? 0) >= (lengths[i * w + j + 1] ?? 0)) {
      i++;
    } else {
      j++;
    }
  }
  return matched;
}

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
