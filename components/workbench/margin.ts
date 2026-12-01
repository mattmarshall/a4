/**
 * The margin marks' glue (margin-marks and desk-style specs): the first stack
 * from the old lens setting, each tone's color in the desk style, the marks
 * handed to the sheet, and the sheet's lens for a stack. Pure, so Node tests
 * it.
 */

import { type MarkTone, type Marks, STACK_LENS } from "../../lib/analysis/index.ts";
import type { LensId, MarginStack } from "../../lib/page/index.ts";
import { type A4Marks, type LensAttr, modelLens, PALETTE } from "../../lib/render/index.ts";

/** The plane Show changes and the Changes stack paint on a sheet, and the lens that shows it. */
export const CHANGES_PLANE = "changes";

/** The first stack, from the lens chosen before stacks existed (read once). */
export function stackFromLens(lens: LensId): { readonly stack: MarginStack; readonly onPage: boolean } {
  switch (lens) {
    case "structure":
      return { stack: "shape", onPage: true };
    case "syntax":
    case "tokens":
      return { stack: "cost", onPage: true };
    case "repetition":
      return { stack: "repetition", onPage: true };
    case "ink":
      return { stack: "shape", onPage: false };
  }
}

const { deco } = PALETTE;

/** A tone's color in the desk style (desk-style spec, Data colors). */
export function toneColor(stack: MarginStack, tone: MarkTone): string {
  switch (tone) {
    case "prose":
      return deco.jade;
    case "structured":
      return deco.brass;
    case "heading":
      return deco.lapis;
    case "changed":
      return deco.lapis;
    case "over":
      return PALETTE.page.gaugeOver;
    case "strong":
      return stack === "cost" ? deco.vermilion : deco.amethyst;
    case "moderate":
      return stack === "cost" ? deco.coral : deco.lilac;
    case "plain":
    case "same":
    case "none":
      return deco.pewter;
  }
}

/** The marks for the sheet: each row's color and finding, a ring on `ringRow`, and the page mark in brass. */
export function sheetMarks(text: string, marks: Marks, stack: MarginStack, ringRow: number | null): A4Marks {
  return {
    text,
    rows: marks.rows.map((m, i) => ({ color: toneColor(stack, m.tone), finding: m.finding, ring: i === ringRow })),
    page: { color: deco.brass, finding: marks.page.finding },
  };
}

/** Pad or trim `marks` to `rows` rows (the sheet wants one per row of the text's grid, at least the page's rows). */
export function fitMarks(marks: A4Marks, rows: number): A4Marks {
  if (marks.rows.length === rows) return marks;
  const blank = { color: deco.pewter, finding: 0 as const };
  const fitted = Array.from({ length: rows }, (_, i) => marks.rows[i] ?? blank);
  return { ...marks, rows: fitted };
}

/**
 * The sheet's lens and lens row for a stack: the stack's lens on the whole
 * page when it's shown there; on one row while that row's card previews it;
 * otherwise Ink. Changes shows its plane.
 */
export function stackLens(
  stack: MarginStack,
  onPage: boolean,
  previewRow: number | null,
): { readonly lens: LensAttr; readonly lensRow: number } {
  const lens: LensAttr = STACK_LENS[stack] ?? modelLens(CHANGES_PLANE);
  if (onPage) return { lens, lensRow: -1 };
  if (previewRow !== null) return { lens, lensRow: previewRow };
  return { lens: "ink", lensRow: -1 };
}
