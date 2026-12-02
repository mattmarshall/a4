/**
 * Flat rendering: the painted page on a canvas, on a paper-colored sheet,
 * under the editor's transparent textarea. Repaints only when what it shows
 * changed (the selection is the textarea's own, so it never repaints this).
 */

import type { PageModel } from "../paint/model.ts";
import { paintPage } from "../paint/page.ts";
import { SHADE_EDGE } from "../paper/uniforms.ts";
import type { Spotlight } from "./paper-view.ts";

export interface FlatSettings {
  /** CSS px per mm. */
  readonly scale: number;
  /** Canvas px per mm (the scale times the device pixel ratio). */
  readonly pxPerMm: number;
  readonly fontFamily: string;
  readonly grid: boolean;
}

const NO_SELECTION = { start: 0, end: 0, focused: false } as const;

export class FlatView {
  /** The flat sheet: paper, page canvas, the paper's grain over it, and the textarea on top. */
  readonly element: HTMLDivElement;
  readonly #paper: HTMLDivElement;
  readonly #page: HTMLCanvasElement;
  readonly #grain: HTMLDivElement;
  /** The line focus's shade over the page, clear across the spotlight's band. */
  readonly #shade: HTMLDivElement;
  #spotlight: Spotlight | null = null;
  #shown: { readonly model: PageModel; readonly settings: FlatSettings } | null = null;

  constructor(input: HTMLTextAreaElement) {
    this.element = document.createElement("div");
    this.element.className = "flat";
    this.#paper = document.createElement("div");
    this.#paper.className = "paper";
    this.#page = document.createElement("canvas");
    this.#page.className = "page";
    this.#page.setAttribute("aria-hidden", "true");
    this.#grain = document.createElement("div");
    this.#grain.className = "grain";
    this.#shade = document.createElement("div");
    this.#shade.className = "shade";
    this.#shade.setAttribute("aria-hidden", "true");
    for (const node of [this.#paper, this.#page, this.#grain, this.#shade, input]) this.element.appendChild(node);
  }

  /** Shade the page around the spotlight's band (mm down the paper), or clear the shade. */
  setShade(spotlight: Spotlight | null): void {
    this.#spotlight = spotlight;
    this.#applyShade();
  }

  #applyShade(): void {
    const spot = this.#spotlight;
    const scale = this.#shown?.settings.scale;
    const style = this.#shade.style;
    if (!spot || !scale || spot.amount <= 0) {
      style.opacity = "0";
      return;
    }
    const edge = SHADE_EDGE * scale;
    const top = spot.top * scale;
    const bottom = spot.bottom * scale;
    const mask = `linear-gradient(to bottom, #000 ${top - edge}px, transparent ${top}px, transparent ${bottom}px, #000 ${bottom + edge}px)`;
    style.maskImage = mask;
    style.setProperty("-webkit-mask-image", mask);
    style.opacity = String(spot.amount);
  }

  /** The paper point (mm) under a client-space point, with the page canvas's box; null before a draw. */
  pageAt(clientX: number, clientY: number): { readonly x: number; readonly y: number } | null {
    const scale = this.#shown?.settings.scale;
    if (!scale) return null;
    const rect = this.#page.getBoundingClientRect();
    return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
  }

  /** A paper box (mm) in client coordinates; null before a draw. */
  clientBox(
    x: number,
    y: number,
    w: number,
    h: number,
  ): { left: number; top: number; width: number; height: number } | null {
    const scale = this.#shown?.settings.scale;
    if (!scale) return null;
    const rect = this.#page.getBoundingClientRect();
    return { left: rect.left + x * scale, top: rect.top + y * scale, width: w * scale, height: h * scale };
  }

  draw(model: PageModel, settings: FlatSettings): void {
    const shown = this.#shown;
    if (
      shown?.model === model &&
      shown.settings.scale === settings.scale &&
      shown.settings.pxPerMm === settings.pxPerMm &&
      shown.settings.fontFamily === settings.fontFamily &&
      shown.settings.grid === settings.grid
    ) {
      return;
    }
    this.#shown = { model, settings };
    const { heightMm } = paintPage(this.#page, model, {
      fontFamily: settings.fontFamily,
      pxPerMm: settings.pxPerMm,
      selection: NO_SELECTION,
      overflow: true,
      grid: settings.grid,
      chrome: "flat",
    });
    const { scale } = settings;
    const { paperW, paperH } = model.spec;
    const width = `${paperW * scale}px`;
    const height = `${heightMm * scale}px`;
    this.element.style.width = width;
    this.element.style.height = height;
    this.#paper.style.width = width;
    this.#paper.style.height = `${paperH * scale}px`;
    this.#grain.style.width = width;
    this.#grain.style.height = `${paperH * scale}px`;
    this.#page.style.width = width;
    this.#page.style.height = height;
    this.#shade.style.width = width;
    this.#shade.style.height = height;
    this.#applyShade();
  }

  /** Forget what was painted, so the next draw repaints (fonts loaded, say). */
  invalidate(): void {
    this.#shown = null;
  }
}
