/**
 * Matching two texts line by line: which lines of the newer text appear in
 * the older one, in order (a longest common subsequence of whole lines). The
 * letter view's Show changes and the margin's Changes stack both use it.
 * Pure: no DOM, no I/O.
 */

/** Which lines of `after` have a match in `before`, by a longest common subsequence of whole lines. */
export function matchedLines(before: readonly string[], after: readonly string[]): boolean[] {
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
