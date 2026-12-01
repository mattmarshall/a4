/**
 * What each row of a page holds, for the margin marks and their cards
 * (margin-marks spec): how full it is, its line's kind and estimated cost,
 * the line's repeated terms, a duplicate or a line it restates, whether it
 * changed against a reference, and its findings. Every row of a wrapped line
 * shares the line's readings; a line's findings sit on its first row.
 *
 * Numbers only: what a stack makes of them is marks.ts, and how they look is
 * the painter's. Pure: no DOM, no I/O, nothing leaves the device.
 */

import { layoutRows, type PageSpec } from "../page/index.ts";
import { classifyLines, type LineKind } from "./classify.ts";
import { DEFAULT_CONFIG } from "./config.ts";
import { matchedLines } from "./match.ts";
import { countSyntax, LETTER_OR_DIGIT } from "./syntax.ts";
import { normalizeTerm, TERM, type TermCount } from "./terms.ts";
import { estimateTokens } from "./tokens.ts";

/** A term counts as repeated on a page at this many uses (margin-marks spec, Repetition). */
const REPEATED_AT = 3;
/** A row's note for a term used this many times or more (margin-marks spec, Findings on a row). */
const OVERUSED_AT = 4;
/** A line's last row this full, or fuller, gets a note (95% of the columns). */
const NEARLY_FULL = 0.95;

/** Two spans of the page that a model found close in meaning, and how close (0 to 1). */
export interface SimilarPair {
  readonly spans: readonly { readonly start: number; readonly end: number }[];
  readonly value: number;
}

export interface ReadoutOptions {
  /** A semantic model's similar pairs, and the text they were computed for (ignored for other text). */
  readonly semantic?: {
    readonly text: string;
    readonly pairs: readonly SimilarPair[];
    /** Similarity at which a line counts as restating another. */
    readonly restateAt: number;
  } | null;
  /** The text to compare against for Changes: the letter before, or the other sheet. */
  readonly reference?: string | null;
}

export type RowFinding =
  | { readonly kind: "restates"; readonly level: "warning"; readonly row: number; readonly similarity: number }
  | { readonly kind: "duplicate"; readonly level: "warning"; readonly row: number }
  | { readonly kind: "past-page"; readonly level: "warning" }
  | { readonly kind: "overused"; readonly level: "note"; readonly term: string; readonly count: number }
  | { readonly kind: "nearly-full"; readonly level: "note"; readonly columns: number };

export interface RowReading {
  /** The visual row, from 0. */
  readonly row: number;
  /** The logical line it belongs to, from 0. */
  readonly line: number;
  /** The line's first row. */
  readonly lineRow: number;
  readonly continuation: boolean;
  /** Characters in the row. */
  readonly columns: number;
  /** Non-whitespace characters over the column count, as the gauge measures. */
  readonly fill: number;
  readonly kind: LineKind;
  /** The line's estimated tokens. */
  readonly tokens: number;
  /** The line's characters (trimmed) per estimated token; null for a blank line. */
  readonly charsPerToken: number | null;
  /** The line's syntax characters. */
  readonly syntax: number;
  /** Terms in the line used REPEATED_AT times or more on the page, most used first. */
  readonly repeated: readonly TermCount[];
  /** The first row of another line that holds the same line, if any. */
  readonly duplicateOf: number | null;
  /** The first row of the line this one is closest to in meaning, and how close, if the model found one. */
  readonly closest: { readonly row: number; readonly similarity: number } | null;
  /** Whether the line isn't in the reference; null with no reference. */
  readonly changed: boolean | null;
  readonly pastPage: boolean;
  /** Findings, on the line's first row only. */
  readonly findings: readonly RowFinding[];
}

export interface PageReadout {
  readonly rows: readonly RowReading[];
  readonly rowsUsed: number;
  readonly pageRows: number;
  readonly tokens: number;
  /** Non-blank lines not in the reference; null with no reference. */
  readonly changedLines: number | null;
  /** Rows with a finding. */
  readonly rowsWithFindings: number;
  readonly hasWarning: boolean;
  /** Whether the semantic model's readings are for this text. */
  readonly semantic: boolean;
}

/** Each line's terms, counted once per use. */
function lineTerms(line: string): string[] {
  const out: string[] = [];
  for (const m of line.matchAll(TERM)) {
    const term = normalizeTerm(m[0]);
    if (term) out.push(term);
  }
  return out;
}

/** The line holding character `offset`. */
function lineAt(starts: readonly number[], offset: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((starts[mid] ?? 0) <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function rowReadout(text: string, spec: PageSpec, options: ReadoutOptions = {}): PageReadout {
  const lines = text.split("\n");
  const rows = layoutRows(text, spec.cols);
  const kinds = classifyLines(lines, DEFAULT_CONFIG.classify, spec.cols);

  // Each line's first row, and where it starts in the text.
  const firstRow: number[] = new Array(lines.length).fill(0);
  rows.forEach((r, i) => {
    if (!r.continuation) firstRow[r.line] = i;
  });
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.length + 1;
  }

  // Term counts over the page, and each line's repeated terms.
  const counts = new Map<string, number>();
  const termsByLine = lines.map(lineTerms);
  for (const terms of termsByLine) for (const t of terms) counts.set(t, (counts.get(t) ?? 0) + 1);
  const repeatedByLine = termsByLine.map((terms) =>
    [...new Set(terms)]
      .map((term) => ({ term, count: counts.get(term) ?? 0 }))
      .filter((t) => t.count >= REPEATED_AT)
      .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term)),
  );

  // Duplicates: the same trimmed line, with a letter or digit, elsewhere on the page.
  const byTrimmed = new Map<string, number[]>();
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t && LETTER_OR_DIGIT.test(t)) byTrimmed.set(t, [...(byTrimmed.get(t) ?? []), i]);
  });
  const duplicateOf = lines.map((line, i) => {
    const same = byTrimmed.get(line.trim());
    const other = same?.find((j) => j !== i);
    return other === undefined ? null : (firstRow[other] ?? null);
  });

  // The model's closest line for each line, from pairs computed for this text.
  const semantic = options.semantic && options.semantic.text === text ? options.semantic : null;
  const closest: ({ row: number; similarity: number } | null)[] = lines.map(() => null);
  if (semantic) {
    for (const pair of semantic.pairs) {
      const [a, b] = pair.spans;
      if (!a || !b) continue;
      const la = lineAt(starts, a.start);
      const lb = lineAt(starts, b.start);
      if (la === lb) continue;
      for (const [from, to] of [
        [la, lb],
        [lb, la],
      ] as const) {
        if ((closest[from]?.similarity ?? -1) < pair.value) {
          closest[from] = { row: firstRow[to] ?? 0, similarity: pair.value };
        }
      }
    }
  }

  // Changes against the reference, by whole lines in order.
  const reference = options.reference ?? null;
  const matched = reference === null ? null : matchedLines(reference.split("\n"), lines);

  // Per-line costs.
  const tokens = lines.map((line) => (line.trim() ? estimateTokens(line.trim()) : 0));

  // The last row of each line (for nearly full).
  const lastRow: number[] = new Array(lines.length).fill(0);
  rows.forEach((r, i) => {
    lastRow[r.line] = i;
  });

  let rowsWithFindings = 0;
  let hasWarning = false;
  const readings: RowReading[] = rows.map((r, i) => {
    const line = lines[r.line] ?? "";
    const trimmed = line.trim();
    const kind = kinds[r.line] ?? "blank";
    const lineTokens = tokens[r.line] ?? 0;
    const pastPage = i >= spec.rows && r.ink > 0;
    const repeated = repeatedByLine[r.line] ?? [];
    const near = closest[r.line] ?? null;
    const findings: RowFinding[] = [];
    if (!r.continuation && trimmed) {
      if (semantic && near && near.similarity >= semantic.restateAt) {
        findings.push({ kind: "restates", level: "warning", row: near.row, similarity: near.similarity });
      }
      const dup = duplicateOf[r.line];
      if (dup !== null && dup !== undefined) findings.push({ kind: "duplicate", level: "warning", row: dup });
      const top = repeated[0];
      if (top && top.count >= OVERUSED_AT) {
        findings.push({ kind: "overused", level: "note", term: top.term, count: top.count });
      }
    }
    if (pastPage) findings.push({ kind: "past-page", level: "warning" });
    const columns = r.end - r.start;
    if (lastRow[r.line] === i && columns / spec.cols >= NEARLY_FULL) {
      findings.push({ kind: "nearly-full", level: "note", columns });
    }
    if (findings.length) rowsWithFindings++;
    if (findings.some((f) => f.level === "warning")) hasWarning = true;
    return {
      row: i,
      line: r.line,
      lineRow: firstRow[r.line] ?? i,
      continuation: r.continuation,
      columns,
      fill: Math.min(1, r.ink / spec.cols),
      kind,
      tokens: lineTokens,
      charsPerToken: lineTokens ? trimmed.length / lineTokens : null,
      syntax: countSyntax(line),
      repeated,
      duplicateOf: duplicateOf[r.line] ?? null,
      closest: near,
      changed: matched === null ? null : Boolean(trimmed) && !matched[r.line],
      pastPage,
      findings,
    };
  });

  let rowsUsed = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    if ((rows[i]?.ink ?? 0) > 0) {
      rowsUsed = i + 1;
      break;
    }
  }
  const changedLines = matched === null ? null : lines.filter((l, i) => l.trim() && !matched[i]).length;
  return {
    rows: readings,
    rowsUsed,
    pageRows: spec.rows,
    tokens: estimateTokens(text),
    changedLines,
    rowsWithFindings,
    hasWarning,
    semantic: semantic !== null,
  };
}
