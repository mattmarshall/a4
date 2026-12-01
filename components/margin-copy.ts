/**
 * The margin marks in English (margin-marks spec): the controls, each stack's
 * reading of a row, the findings as sentences, and the page card. Plain
 * strings and pure functions, so a test can check them.
 *
 * Like desk-copy.ts, it imports lib/ by relative path, so Node tests load it.
 */

import type { MarginStack, MarkersMode } from "../lib/page/index.ts";
import type { PageReadout, RowFinding, RowReading } from "../lib/analysis/index.ts";
import { plural } from "./analysis-copy.ts";

export const MARGIN_WORDS = {
  marginShows: "Margin shows",
  marginHint: "What the marks in the right margin show for each row",
  markers: "Markers",
  markersHint: "Show the margin's marks, mute them, or hide them",
  stacks: {
    shape: "Shape",
    cost: "Cost",
    repetition: "Repetition",
    changes: "Changes",
  } satisfies Record<MarginStack, string>,
  modes: {
    shown: "Shown",
    muted: "Muted",
    hidden: "Hidden",
  } satisfies Record<MarkersMode, string>,
  showOnPage: "Show on the page",
  hideFromPage: "Hide from the page",
  page: "Page",
  hoverHint: "Hover a row’s mark, or press Ctrl+. on a row, for that line.",
  nothingToCompare: "Nothing to compare against",
} as const;

/** Go to row N: a row the line restates or duplicates. */
export const goToRow = (row: number) => `Go to row ${row + 1}`;
/** Mark or unmark a repeated term across the page. */
export const markTerm = (term: string, marked: boolean) => `${marked ? "Unmark" : "Mark"} “${term}”`;

/** What the Changes reading compares against. */
export type ReferenceKind = "letter" | "sheet" | null;

const KIND_WORDS = { prose: "Prose", structured: "Structured", heading: "Heading", blank: "Blank" } as const;

/** One stack's reading of a row, in a sentence. */
function rowReading(
  row: RowReading,
  stack: MarginStack,
  context: { readonly reference: ReferenceKind; readonly restateAt: number | null },
): string {
  switch (stack) {
    case "shape":
      return `${KIND_WORDS[row.kind]} line`;
    case "cost": {
      if (row.charsPerToken === null) return "No tokens";
      const syntax = row.syntax ? ` · ${plural(row.syntax, "syntax character")}` : "";
      return `≈${plural(row.tokens, "token")} · ${row.charsPerToken.toFixed(1)} characters per token${syntax}`;
    }
    case "repetition": {
      const near = row.closest;
      if (near && context.restateAt !== null && near.similarity >= context.restateAt) {
        return `Restates row ${near.row + 1} (${near.similarity.toFixed(2)})`;
      }
      const terms = row.repeated.slice(0, 3).map((t) => `“${t.term}” ×${t.count}`);
      if (terms.length) return `Repeats ${terms.join(", ")}`;
      return "No repeated terms";
    }
    case "changes":
      if (row.changed === null || context.reference === null) return MARGIN_WORDS.nothingToCompare;
      if (context.reference === "letter") {
        return row.changed ? "Changed since the letter before" : "Same as the letter before";
      }
      return row.changed ? "Differs from the other sheet" : "Same as the other sheet";
  }
}

/** A card's readings: the chosen stack's first, then the others in stack order. */
export function rowReadings(
  row: RowReading,
  stack: MarginStack,
  context: { readonly reference: ReferenceKind; readonly restateAt: number | null },
): { readonly first: string; readonly rest: readonly string[] } {
  const order: MarginStack[] = ["shape", "cost", "repetition", "changes"];
  return {
    first: rowReading(row, stack, context),
    rest: order.filter((s) => s !== stack).map((s) => rowReading(row, s, context)),
  };
}

/** A finding as a sentence. */
export function findingSentence(finding: RowFinding, cols: number): string {
  switch (finding.kind) {
    case "restates":
      return `Restates row ${finding.row + 1} (${finding.similarity.toFixed(2)})`;
    case "duplicate":
      return `The same line as row ${finding.row + 1}`;
    case "past-page":
      return "Past the page’s last row";
    case "overused":
      return `“${finding.term}” appears ${finding.count} times on this page`;
    case "nearly-full":
      return `Nearly full: ${finding.columns} of ${cols} columns`;
  }
}

/** A row card's heading: "Row 14 · 72 of 80 columns". */
export const rowHeading = (row: RowReading, cols: number) => `Row ${row.row + 1} · ${row.columns} of ${cols} columns`;

/** The page card's lines, after its heading ("Page · Balanced"). */
export function pageLines(readout: PageReadout, reference: ReferenceKind): string[] {
  const changed =
    readout.changedLines === null || reference === null
      ? MARGIN_WORDS.nothingToCompare
      : `${plural(readout.changedLines, "line")} changed ${reference === "letter" ? "since the letter before" : "from the other sheet"}`;
  return [
    `${readout.rowsUsed} of ${readout.pageRows} rows · ≈${plural(readout.tokens, "token")}`,
    changed,
    `${plural(readout.rowsWithFindings, "row")} with findings`,
  ];
}
