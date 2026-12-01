/**
 * What both renderings share for the line focus (line-focus spec): the
 * strips a frame asks for, and their canvases, each painted at the size its
 * strip shows and repainted only when what it shows changed.
 */

import { type SlotRegion, type StripRect, type StripRequest, stripLayout } from "../focus/layout.ts";
import type { PageModel } from "../paint/model.ts";
import { paintStrip } from "../paint/strip.ts";
import type { EditorSelection } from "./editor.ts";

/** A strip a frame draws: a lifted run's slot, its emphasis, and how far it has risen (0 to 1, a little past while overshooting). */
export interface ViewStrip {
  readonly key: string;
  readonly region: SlotRegion;
  readonly emphasis: "primary" | "related";
  readonly t: number;
  /** Sinking back: it keeps the place it had, and the others are laid out without it. */
  readonly leaving: boolean;
}

/**
 * Each strip's rectangle: the strips rising or up are laid out together; a
 * strip sinking back keeps the rectangle it last had (`last`, by key), so a
 * new focus doesn't push it around, nor it the new focus. `last` is updated.
 */
export function placeStrips(
  canvas: { w: number; h: number },
  strips: readonly ViewStrip[],
  requests: readonly StripRequest[],
  last: Map<string, StripRect>,
): (StripRect | undefined)[] {
  const staying = strips.flatMap((s, i) => (s.leaving ? [] : [i]));
  const laid = stripLayout(
    canvas,
    staying.flatMap((i) => {
      const r = requests[i];
      return r ? [r] : [];
    }),
  );
  const out: (StripRect | undefined)[] = strips.map(() => undefined);
  staying.forEach((i, k) => {
    out[i] = laid[k];
  });
  strips.forEach((s, i) => {
    const r = requests[i];
    if (s.leaving) out[i] = last.get(s.key) ?? (r ? stripLayout(canvas, [r])[0] : undefined);
  });
  last.clear();
  strips.forEach((s, i) => {
    const rect = out[i];
    if (rect) last.set(s.key, rect);
  });
  return out;
}

/** The primary strip that's rising or up, by index; -1 for none. */
export function primaryIndex(strips: readonly ViewStrip[]): number {
  return strips.findIndex((s) => s.emphasis === "primary" && !s.leaving);
}

/** What a strip's canvas depends on. */
interface StripContent {
  readonly model: PageModel;
  readonly region: SlotRegion;
  readonly cellPx: number;
  readonly dpr: number;
  readonly fontFamily: string;
  readonly grid: boolean;
  readonly selection: EditorSelection;
}

const sameRegion = (a: SlotRegion, b: SlotRegion) =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.rows[0] === b.rows[0] && a.rows[1] === b.rows[1];

const sameContent = (a: StripContent, b: StripContent) =>
  a.model === b.model &&
  sameRegion(a.region, b.region) &&
  a.cellPx === b.cellPx &&
  a.dpr === b.dpr &&
  a.fontFamily === b.fontFamily &&
  a.grid === b.grid &&
  a.selection.start === b.selection.start &&
  a.selection.end === b.selection.end &&
  a.selection.focused === b.selection.focused;

/** Development only: how many times sheets painted a strip. */
function countStripPaint() {
  if (!import.meta.env?.DEV) return;
  const g = globalThis as { __a4StripPaints?: number };
  g.__a4StripPaints = (g.__a4StripPaints ?? 0) + 1;
}

export class StripCanvases {
  readonly #entries = new Map<string, { canvas: HTMLCanvasElement; content: StripContent; version: number }>();

  /**
   * The canvas for `strip`, its cells `cellPx` CSS px tall, and its version,
   * which changes whenever it's repainted. The cell height is rounded to a
   * whole pixel, so a strip that barely moves isn't repainted.
   */
  paint(
    strip: ViewStrip,
    model: PageModel,
    cellPx: number,
    settings: Omit<StripContent, "model" | "region" | "cellPx">,
  ): { canvas: HTMLCanvasElement; version: number } {
    const content: StripContent = { ...settings, model, region: strip.region, cellPx: Math.max(1, Math.round(cellPx)) };
    let entry = this.#entries.get(strip.key);
    if (entry && sameContent(entry.content, content)) return entry;
    const canvas = entry?.canvas ?? document.createElement("canvas");
    paintStrip(canvas, model, strip.region, {
      fontFamily: content.fontFamily,
      pxPerMm: (content.cellPx * content.dpr) / model.spec.cellH,
      selection: content.selection,
      overflow: false,
      grid: content.grid,
      chrome: "texture",
    });
    countStripPaint();
    entry = { canvas, content, version: (entry?.version ?? 0) + 1 };
    this.#entries.set(strip.key, entry);
    return entry;
  }

  /** Forget every canvas but those for `keys`. */
  keep(keys: ReadonlySet<string>): void {
    for (const key of this.#entries.keys()) if (!keys.has(key)) this.#entries.delete(key);
  }

  /** Repaint every canvas on its next use (fonts loaded, say). */
  invalidate(): void {
    this.#entries.clear();
  }
}
