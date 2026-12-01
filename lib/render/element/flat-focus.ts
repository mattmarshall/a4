/**
 * The line focus in flat rendering (line-focus spec): each strip rises over
 * the page from its slot, with a soft shadow falling away from the lamp, and
 * pale brass side faces drawn flat from the slot's edges to the strip's.
 * The layer covers the stage; it takes the pointer only over a strip, where
 * a press puts the caret in that strip's row. Strips are laid out on the
 * part of the stage the window shows, so a strip is never placed off screen.
 */

import { lightDirection } from "../paper/uniforms.ts";
import type { ScreenQuad, StripRect } from "../focus/layout.ts";
import type { PageModel } from "../paint/model.ts";
import { PALETTE } from "../palette.ts";
import type { A4Bounds } from "./contract.ts";
import type { EditorSelection } from "./editor.ts";
import { placeStrips, primaryIndex, StripCanvases, type ViewStrip } from "./strips.ts";

export interface FlatFocusFrame {
  readonly model: PageModel;
  readonly strips: readonly ViewStrip[];
  /** A paper box (mm) in client coordinates (FlatView.clientBox). */
  readonly clientBox: (x: number, y: number, w: number, h: number) => A4Bounds | null;
  readonly selection: EditorSelection;
  readonly fontFamily: string;
  readonly grid: boolean;
  /** The lamp's azimuth in degrees, for the direction the shadow falls. */
  readonly light: number;
}

/** The side faces' fill and their joining edges, and the shadow's darkness, fully up. */
const FACE_ALPHA = 0.07;
const EDGE_ALPHA = 0.18;
const SHADOW_ALPHA = 0.28;

/** The palette's brass at `alpha`. */
function brass(alpha: number): string {
  const n = Number.parseInt(PALETTE.deco.brass.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class FlatFocusLayer {
  readonly element: HTMLDivElement;
  readonly #faces: HTMLCanvasElement;
  readonly #canvases = new StripCanvases();
  /** Each strip's last rectangle, so a sinking strip keeps its place. */
  readonly #rects = new Map<string, StripRect>();
  readonly #press: (offset: number) => void;
  /** Each shown strip's canvas and what a press on it maps to. */
  #shown: { strip: ViewStrip; canvas: HTMLCanvasElement }[] = [];
  #model: PageModel | null = null;

  constructor(press: (offset: number) => void) {
    this.#press = press;
    this.element = document.createElement("div");
    this.element.className = "focus";
    this.#faces = document.createElement("canvas");
    this.#faces.className = "focus-faces";
    this.#faces.setAttribute("aria-hidden", "true");
    this.element.appendChild(this.#faces);
  }

  /** Forget painted strips (fonts loaded, say). */
  invalidate(): void {
    this.#canvases.invalidate();
  }

  /** Draw the frame's strips. Returns the primary strip's box in client coordinates, or null. */
  draw(frame: FlatFocusFrame): A4Bounds | null {
    this.#model = frame.model;
    const keys = new Set(frame.strips.map((s) => s.key));
    this.#canvases.keep(keys);
    for (const { canvas, strip } of this.#shown) if (!keys.has(strip.key)) canvas.remove();
    this.#shown = [];
    const ctx = this.#faces.getContext("2d");
    if (frame.strips.length === 0) {
      this.#faces.width = 0;
      this.#faces.height = 0;
      this.#rects.clear();
      return null;
    }

    // The part of the stage the window shows, in client coordinates.
    const stage = this.element.getBoundingClientRect();
    const left = Math.max(stage.left, 0);
    const top = Math.max(stage.top, 0);
    const right = Math.min(stage.right, window.innerWidth);
    const bottom = Math.min(stage.bottom, window.innerHeight);
    const box = { w: Math.max(1, right - left), h: Math.max(1, bottom - top) };

    const slots = frame.strips.map((s) => frame.clientBox(s.region.x, s.region.y, s.region.w, s.region.h));
    const quad = (b: A4Bounds): ScreenQuad => {
      const x0 = b.left - left;
      const y0 = b.top - top;
      return [
        { x: x0, y: y0 },
        { x: x0 + b.width, y: y0 },
        { x: x0 + b.width, y: y0 + b.height },
        { x: x0, y: y0 + b.height },
      ];
    };
    const requests = frame.strips.flatMap((s, i) => {
      const slot = slots[i];
      return slot ? [{ emphasis: s.emphasis, region: s.region, slot: quad(slot), cellH: frame.model.spec.cellH }] : [];
    });
    if (requests.length !== frame.strips.length) return null;
    const rects = placeStrips(box, frame.strips, requests, this.#rects);

    // The faces canvas covers the shown part of the stage.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.#faces.style.left = `${left - stage.left}px`;
    this.#faces.style.top = `${top - stage.top}px`;
    this.#faces.style.width = `${box.w}px`;
    this.#faces.style.height = `${box.h}px`;
    this.#faces.width = Math.round(box.w * dpr);
    this.#faces.height = Math.round(box.h * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx?.clearRect(0, 0, box.w, box.h);

    const [lx, , lz] = lightDirection(frame.light, 52);
    const away = Math.hypot(lx, lz) || 1;
    frame.strips.forEach((strip, i) => {
      const rect = rects[i];
      const slot = requests[i]?.slot;
      if (!rect || !slot) return;
      const t = strip.t;
      const at = this.#at(slot, rect, t);
      if (ctx) this.#drawFaces(ctx, slot, at, Math.min(Math.max(t, 0), 1), [-lx / away, -lz / away]);
      const painted = this.#canvases.paint(strip, frame.model, rect.cellPx, {
        dpr,
        fontFamily: frame.fontFamily,
        grid: frame.grid,
        selection: frame.selection,
      });
      const canvas = painted.canvas;
      if (canvas.parentNode !== this.element) {
        canvas.className = "focus-strip";
        canvas.addEventListener("pointerdown", (e) => this.#pressStrip(canvas, e));
        this.element.appendChild(canvas);
      }
      canvas.style.left = `${at.x + left - stage.left}px`;
      canvas.style.top = `${at.y + top - stage.top}px`;
      canvas.style.width = `${at.w}px`;
      canvas.style.height = `${at.h}px`;
      canvas.style.zIndex = strip.emphasis === "primary" ? "2" : "1";
      this.#shown.push({ strip, canvas });
    });

    const first = rects[primaryIndex(frame.strips)];
    if (!first) return null;
    return { left: left + first.x, top: top + first.y, width: first.w, height: first.h };
  }

  /** The strip's box at lift `t`: from its slot's box (0) to its laid-out rectangle (1). */
  #at(slot: ScreenQuad, rect: StripRect, t: number) {
    const x0 = slot[0].x;
    const y0 = slot[0].y;
    const w0 = slot[1].x - x0;
    const h0 = slot[3].y - y0;
    return { x: lerp(x0, rect.x, t), y: lerp(y0, rect.y, t), w: lerp(w0, rect.w, t), h: lerp(h0, rect.h, t) };
  }

  /** The shadow under the strip, and the four faces from the slot's edges to the strip's. */
  #drawFaces(
    ctx: CanvasRenderingContext2D,
    slot: ScreenQuad,
    at: { x: number; y: number; w: number; h: number },
    rise: number,
    away: [number, number],
  ): void {
    const reach = 4 + 10 * rise;
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${SHADOW_ALPHA * rise})`;
    ctx.shadowBlur = 6 + 10 * rise;
    ctx.shadowOffsetX = away[0] * reach;
    ctx.shadowOffsetY = away[1] * reach;
    ctx.fillStyle = "rgba(0, 0, 0, 1)";
    // Only the shadow shows: the strip's canvas covers the rectangle that casts it.
    ctx.fillRect(at.x + 1, at.y + 1, Math.max(0, at.w - 2), Math.max(0, at.h - 2));
    ctx.restore();

    const strip: ScreenQuad = [
      { x: at.x, y: at.y },
      { x: at.x + at.w, y: at.y },
      { x: at.x + at.w, y: at.y + at.h },
      { x: at.x, y: at.y + at.h },
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const a = slot[i];
      const b = slot[j];
      const c = strip[j];
      const d = strip[i];
      if (!a || !b || !c || !d) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fillStyle = brass(FACE_ALPHA * rise);
      ctx.fill();
    }
    ctx.strokeStyle = brass(EDGE_ALPHA * rise);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = slot[i];
      const d = strip[i];
      if (!a || !d) continue;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(d.x, d.y);
    }
    ctx.stroke();
  }

  /** A press on a strip: the caret goes to the cell under it, in that strip's row. */
  #pressStrip(canvas: HTMLCanvasElement, e: PointerEvent): void {
    const shown = this.#shown.find((s) => s.canvas === canvas);
    const model = this.#model;
    if (!shown || !model || e.button !== 0) return;
    e.preventDefault();
    const box = canvas.getBoundingClientRect();
    const { region } = shown.strip;
    const { spec, rows, text } = model;
    const x = region.x + ((e.clientX - box.left) / box.width) * region.w;
    const y = region.y + ((e.clientY - box.top) / box.height) * region.h;
    const row = Math.min(Math.max(Math.floor((y - spec.marginY) / spec.cellH), region.rows[0]), region.rows[1]);
    const col = Math.min(Math.max(Math.floor((x - spec.marginX) / spec.cellW), 0), spec.cols);
    const r = rows[row];
    this.#press(r ? r.start + Math.min(col, r.end - r.start) : text.length);
  }
}
