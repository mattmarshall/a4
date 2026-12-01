/**
 * What a margin stack makes of the row readout (margin-marks spec): one tone
 * per row, and a finding level. The tones are names, not colors; the desk
 * style's palette colors them (desk-style spec, Data colors). Rows past the
 * page take "over" in every stack. Pure.
 */

import type { MarginStack } from "../page/index.ts";
import type { PageReadout, RowReading } from "./readout.ts";

export type MarkTone =
  | "none"
  | "over"
  | "prose"
  | "structured"
  | "heading"
  | "strong"
  | "moderate"
  | "plain"
  | "changed"
  | "same";

/** 0: no finding, 1: a note, 2: a warning. */
type FindingLevel = 0 | 1 | 2;

/** Cost: strong under this many characters per estimated token. */
const COST_STRONG_BELOW = 3.3;
/** Cost: moderate under this many, plain at this many or more. */
const COST_MODERATE_BELOW = 3.8;
/** Repetition: strong when a line's term is used this many times or more on the page. */
const TERM_STRONG_AT = 6;

interface RowMark {
  readonly tone: MarkTone;
  readonly finding: FindingLevel;
}

interface PageMark {
  /** Rows used over the page's rows, at most 1. */
  readonly fill: number;
  readonly finding: FindingLevel;
}

export interface Marks {
  readonly rows: readonly RowMark[];
  readonly page: PageMark;
}

function toneFor(row: RowReading, stack: MarginStack, restateAt: number | null): MarkTone {
  if (row.pastPage) return "over";
  if (row.kind === "blank") return "none";
  switch (stack) {
    case "shape":
      return row.kind;
    case "cost": {
      const cpt = row.charsPerToken;
      if (cpt === null) return "plain";
      if (cpt < COST_STRONG_BELOW) return "strong";
      return cpt < COST_MODERATE_BELOW ? "moderate" : "plain";
    }
    case "repetition": {
      const top = row.repeated[0]?.count ?? 0;
      const restates = restateAt !== null && row.closest !== null && row.closest.similarity >= restateAt;
      if (restates || top >= TERM_STRONG_AT) return "strong";
      return top > 0 ? "moderate" : "plain";
    }
    case "changes":
      if (row.changed === null) return "plain";
      return row.changed ? "changed" : "same";
  }
}

function levelOf(row: RowReading): FindingLevel {
  if (row.findings.some((f) => f.level === "warning")) return 2;
  return row.findings.length ? 1 : 0;
}

/**
 * Each row's tone in `stack`, and its finding level. `restateAt` is the
 * similarity at which a line restates another, when the semantic model has
 * scored this text; null before it has.
 */
export function marksFor(readout: PageReadout, stack: MarginStack, restateAt: number | null): Marks {
  const rows = readout.rows.map((row) => ({
    tone: toneFor(row, stack, readout.semantic ? restateAt : null),
    finding: levelOf(row),
  }));
  let finding: FindingLevel = 0;
  if (readout.hasWarning) finding = 2;
  else if (readout.rowsWithFindings) finding = 1;
  return { rows, page: { fill: Math.min(1, readout.rowsUsed / readout.pageRows), finding } };
}

/** The stack's lens on the page (margin-marks spec, Showing a stack on the page); Changes is a plane. */
export const STACK_LENS = {
  shape: "structure",
  cost: "tokens",
  repetition: "repetition",
  changes: null,
} as const satisfies Record<MarginStack, string | null>;
