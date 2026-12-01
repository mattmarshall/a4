/**
 * The reel in Canvas 2D (margin-reel spec, without WebGPU): the same layout
 * and colors as the 3D reel, with each face foreshortened by the cosine of
 * its angle and shaded from the lamp's direction, the stepped brass bezel
 * and its double rule, and the knurled knob turning with the drum.
 */

import { PALETTE } from "../palette.ts";
import { AXIS_Y, DRUM_R, displayFont, KNOB, lampDirection, REEL_H, REEL_W, steppedPath, WINDOW } from "./layout.ts";
import { STEP } from "./motion.ts";

const { deco } = PALETTE;

/** A vertical brass gradient, lit from above when `lightY` is negative. */
function brass(ctx: CanvasRenderingContext2D, y0: number, y1: number, lightY: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, lightY < 0 ? y0 : y1, 0, lightY < 0 ? y1 : y0);
  g.addColorStop(0, deco.brassLight);
  g.addColorStop(0.45, deco.brass);
  g.addColorStop(1, deco.brassDark);
  return g;
}

export class FallbackReel {
  readonly #ctx: CanvasRenderingContext2D;
  readonly #canvas: HTMLCanvasElement;
  readonly #names: readonly string[];

  constructor(canvas: HTMLCanvasElement, names: readonly string[]) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2D canvas.");
    this.#canvas = canvas;
    this.#ctx = ctx;
    this.#names = names.map((n) => n.toUpperCase());
  }

  /** Draw the reel at `angle` (degrees), lit from the lamp at `light` (azimuth). */
  draw(angle: number, light: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(REEL_W * dpr);
    const h = Math.round(REEL_H * dpr);
    if (this.#canvas.width !== w || this.#canvas.height !== h) {
      this.#canvas.width = w;
      this.#canvas.height = h;
    }
    const ctx = this.#ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, REEL_W, REEL_H);
    const [, ly] = lampDirection(light);
    this.#plate(ly);
    this.#drum(angle, ly);
    this.#knob(angle, ly);
    this.#bezel(ly);
  }

  #plate(ly: number): void {
    const ctx = this.#ctx;
    steppedPath(ctx, 1, 1, REEL_W - 1, REEL_H - 1, 7);
    ctx.fillStyle = deco.lacquer;
    ctx.fill();
    // A soft sheen across the lacquer, from the lamp's side.
    const sheen = ctx.createLinearGradient(0, ly < 0 ? 0 : REEL_H, 0, ly < 0 ? REEL_H : 0);
    sheen.addColorStop(0, "rgba(255, 245, 225, 0.14)");
    sheen.addColorStop(0.5, "rgba(255, 245, 225, 0.02)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0.25)");
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = brass(ctx, 0, REEL_H, ly);
    ctx.stroke();
  }

  #drum(angle: number, ly: number): void {
    const ctx = this.#ctx;
    const { x0, x1, y0, y1 } = WINDOW;
    ctx.save();
    steppedPath(ctx, x0, y0, x1, y1, 5);
    ctx.clip();
    ctx.fillStyle = "#050504";
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const first = Math.floor(angle / STEP) - 2;
    for (let f = first; f <= first + 4; f++) {
      const phi = ((f * STEP - angle) * Math.PI) / 180;
      if (Math.cos(phi) <= 0.02) continue;
      const half = (STEP * Math.PI) / 360;
      const top = AXIS_Y + DRUM_R * Math.sin(Math.max(-Math.PI / 2, phi - half));
      const bottom = AXIS_Y + DRUM_R * Math.sin(Math.min(Math.PI / 2, phi + half));
      // Lit where the face turns toward the lamp.
      const lit = Math.max(0, Math.cos(phi + ly * 0.9));
      const shade = Math.round(16 + lit * 28);
      ctx.fillStyle = `rgb(${shade}, ${shade - 2}, ${shade - 4})`;
      ctx.fillRect(x0, top, x1 - x0, bottom - top);
      ctx.fillStyle = deco.brass;
      ctx.globalAlpha = 0.35 + 0.55 * lit;
      ctx.fillRect(x0, top, x1 - x0, 0.8);
      ctx.globalAlpha = 1;
      const name = this.#names[((f % this.#names.length) + this.#names.length) % this.#names.length] ?? "";
      ctx.save();
      ctx.translate((x0 + x1) / 2, AXIS_Y + DRUM_R * Math.sin(phi));
      ctx.scale(1, Math.cos(phi));
      ctx.font = `600 13px ${displayFont()}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.letterSpacing = "1.3px";
      ctx.globalAlpha = 0.35 + 0.65 * lit;
      ctx.fillStyle = "#000";
      ctx.fillText(name, 0.6, 1);
      ctx.fillStyle = deco.ivory;
      ctx.fillText(name, 0, 0);
      ctx.restore();
    }
    // The drum's curve: dark at the top and bottom of the window, a glint above center.
    const depth = ctx.createLinearGradient(0, y0, 0, y1);
    depth.addColorStop(0, "rgba(0, 0, 0, 0.85)");
    depth.addColorStop(0.3, "rgba(0, 0, 0, 0)");
    depth.addColorStop(ly < 0 ? 0.4 : 0.6, "rgba(255, 245, 220, 0.08)");
    depth.addColorStop(0.7, "rgba(0, 0, 0, 0)");
    depth.addColorStop(1, "rgba(0, 0, 0, 0.88)");
    ctx.fillStyle = depth;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  }

  #knob(angle: number, ly: number): void {
    const ctx = this.#ctx;
    const { x0, x1, r } = KNOB;
    const y0 = WINDOW.y0;
    const y1 = WINDOW.y1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    ctx.fillStyle = brass(ctx, AXIS_Y - r, AXIS_Y + r, ly);
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // Knurled ridges along the axis, turning with the drum.
    for (let i = 0; i < 48; i++) {
      const a = ((i * 7.5 - angle) * Math.PI) / 180;
      if (Math.cos(a) <= 0) continue;
      const y = AXIS_Y + r * Math.sin(a);
      ctx.strokeStyle = deco.brassDark;
      ctx.globalAlpha = 0.35 + 0.5 * Math.cos(a);
      ctx.lineWidth = 0.5 + 0.8 * Math.cos(a);
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const round = ctx.createLinearGradient(x0, 0, x1, 0);
    round.addColorStop(0, "rgba(0, 0, 0, 0.45)");
    round.addColorStop(0.35, "rgba(255, 240, 200, 0.25)");
    round.addColorStop(1, "rgba(0, 0, 0, 0.55)");
    ctx.fillStyle = round;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  }

  #bezel(ly: number): void {
    const ctx = this.#ctx;
    const { x0, x1, y0, y1 } = WINDOW;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = brass(ctx, y0 - 4, y1 + 4, ly);
    steppedPath(ctx, x0 - 2, y0 - 2, x1 + 2, y1 + 2, 6);
    ctx.stroke();
    ctx.lineWidth = 0.9;
    steppedPath(ctx, x0 - 6.5, y0 - 6, x1 + 6.5, y1 + 6, 8);
    ctx.stroke();
    ctx.lineWidth = 1.4;
    steppedPath(ctx, KNOB.x0 - 2, y0 - 2, KNOB.x1 + 2, y1 + 2, 4);
    ctx.stroke();
    ctx.fillStyle = deco.brass;
    for (const [x, d] of [
      [x0 - 9.5, 1],
      [x1 + 9.5, -1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x - 2.5 * d, AXIS_Y - 4);
      ctx.lineTo(x + 2.5 * d, AXIS_Y);
      ctx.lineTo(x - 2.5 * d, AXIS_Y + 4);
      ctx.closePath();
      ctx.fill();
    }
  }
}
