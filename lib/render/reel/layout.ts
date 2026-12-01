/**
 * The reel's layout in CSS px, and the 2D canvases its renderers draw from
 * (margin-reel and desk-style specs): a black lacquer plate with a stepped
 * brass bezel around the window, the drum behind it with engraved ivory
 * names, and a knurled brass knob at the drum's right end through a slot.
 * Both renderings share these, so they look alike.
 */

import { PALETTE } from "../palette.ts";
import { FACES } from "./motion.ts";

/** The reel's size in CSS px. */
export const REEL_W = 172;
export const REEL_H = 72;
/** The window onto the drum, and the drum's axis and radius. */
export const WINDOW = { x0: 12, x1: 128, y0: 11, y1: 61 } as const;
export const AXIS_Y = (WINDOW.y0 + WINDOW.y1) / 2;
export const DRUM_R = 31;
/** The knob at the drum's right end, through its own slot. */
export const KNOB = { x0: 136, x1: 158, r: 33 } as const;
/** The plate's stepped corners. */
const STEP_PX = 7;

/** The display face for engraved names, resolved from the page's --font-display. */
export function displayFont(): string {
  if (typeof document === "undefined") return "sans-serif";
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim();
  return family || "sans-serif";
}

/** A canvas to draw into: an OffscreenCanvas where there is one. */
function canvas2d(
  width: number,
  height: number,
): {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
} {
  const canvas =
    typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(width, height) : document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new Error("No 2D canvas.");
  return { canvas, ctx };
}

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** A rectangle with stepped corners, as a path. */
export function steppedPath(ctx: Ctx2D, x0: number, y0: number, x1: number, y1: number, s: number): void {
  const h = s / 2;
  ctx.beginPath();
  ctx.moveTo(x0 + s, y0);
  ctx.lineTo(x1 - s, y0);
  ctx.lineTo(x1 - s, y0 + h);
  ctx.lineTo(x1 - h, y0 + h);
  ctx.lineTo(x1 - h, y0 + s);
  ctx.lineTo(x1, y0 + s);
  ctx.lineTo(x1, y1 - s);
  ctx.lineTo(x1 - h, y1 - s);
  ctx.lineTo(x1 - h, y1 - h);
  ctx.lineTo(x1 - s, y1 - h);
  ctx.lineTo(x1 - s, y1);
  ctx.lineTo(x0 + s, y1);
  ctx.lineTo(x0 + s, y1 - h);
  ctx.lineTo(x0 + h, y1 - h);
  ctx.lineTo(x0 + h, y1 - s);
  ctx.lineTo(x0, y1 - s);
  ctx.lineTo(x0, y0 + s);
  ctx.lineTo(x0 + h, y0 + s);
  ctx.lineTo(x0 + h, y0 + h);
  ctx.lineTo(x0 + s, y0 + h);
  ctx.closePath();
}

/** Material codes in the drum atlas's alpha: lacquer, ivory, brass. */
const MATERIAL = { lacquer: 1, ivory: 0.6, brass: 0.2 } as const;

/**
 * The drum's faces, top to bottom: each name engraved in ivory capitals on
 * lacquer, with a brass hairline between faces. RGB is the color; alpha
 * codes the material (MATERIAL) for the 3D shader.
 */
export function drumAtlas(names: readonly string[], scale: number) {
  const faceH = Math.round(64 * scale);
  const w = Math.round((WINDOW.x1 - WINDOW.x0) * 2 * scale);
  const { canvas, ctx } = canvas2d(w, faceH * FACES);
  const { deco } = PALETTE;
  const code = (m: number) => Math.round(m * 255);
  for (let f = 0; f < FACES; f++) {
    const y = f * faceH;
    ctx.fillStyle = deco.lacquer;
    ctx.globalAlpha = 1;
    ctx.fillRect(0, y, w, faceH);
    ctx.fillStyle = deco.brass;
    ctx.fillRect(0, y, w, Math.max(1, Math.round(1.5 * scale)));
    const name = (names[f % names.length] ?? "").toUpperCase();
    ctx.font = `600 ${Math.round(26 * scale)}px ${displayFont()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.letterSpacing = `${(0.1 * 26 * scale).toFixed(1)}px`;
    ctx.fillStyle = deco.ivory;
    ctx.fillText(name, w / 2, y + faceH / 2 + 1 * scale);
  }
  // Alpha: the material, read from each pixel's brightness (ivory light, lacquer dark, brass mid).
  const image = ctx.getImageData(0, 0, w, faceH * FACES);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] ?? 0;
    const g = px[i + 1] ?? 0;
    const b = px[i + 2] ?? 0;
    const warm = r - b;
    let m: number = MATERIAL.lacquer;
    if (warm > 60 && g < 170) m = MATERIAL.brass;
    else if (g > 90) m = MATERIAL.ivory;
    px[i + 3] = code(m);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * The plate: R is height (the bezel's bevels rise toward the window), G is 1
 * on brass and 0 on lacquer, and alpha is 0 where the plate is cut away (the
 * window and the knob's slot).
 */
export function plateMap(scale: number) {
  const w = Math.round(REEL_W * scale);
  const h = Math.round(REEL_H * scale);
  const { canvas, ctx } = canvas2d(w, h);
  ctx.scale(scale, scale);
  // The lacquer plate, low and flat.
  steppedPath(ctx, 1, 1, REEL_W - 1, REEL_H - 1, STEP_PX);
  ctx.fillStyle = "rgb(40, 0, 0)";
  ctx.fill();
  // The plate's brass edge.
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgb(90, 255, 0)";
  ctx.stroke();
  // The bezel: stepped brass rings, rising toward the window.
  for (let i = 6; i >= 0; i--) {
    steppedPath(ctx, WINDOW.x0 - i, WINDOW.y0 - i, WINDOW.x1 + i, WINDOW.y1 + i, 6 + i * 0.6);
    const height = 120 + (6 - i) * 20;
    ctx.fillStyle = `rgb(${height}, 255, 0)`;
    ctx.fill();
  }
  // A second, thin brass rule outside the bezel: the double rule.
  steppedPath(ctx, WINDOW.x0 - 9, WINDOW.y0 - 8.5, WINDOW.x1 + 9, WINDOW.y1 + 8.5, 9);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = "rgb(150, 255, 0)";
  ctx.stroke();
  // The knob's slot, framed in brass.
  steppedPath(ctx, KNOB.x0 - 3, WINDOW.y0 - 3, KNOB.x1 + 3, WINDOW.y1 + 3, 4);
  ctx.fillStyle = "rgb(170, 255, 0)";
  ctx.fill();
  // Chevrons pointing at the window's center line.
  ctx.fillStyle = "rgb(190, 255, 0)";
  for (const [x, d] of [
    [WINDOW.x0 - 10.5, 1],
    [WINDOW.x1 + 10.5, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - 2.5 * d, AXIS_Y - 4);
    ctx.lineTo(x + 2.5 * d, AXIS_Y);
    ctx.lineTo(x - 2.5 * d, AXIS_Y + 4);
    ctx.closePath();
    ctx.fill();
  }
  // Cut the window and the slot.
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";
  steppedPath(ctx, WINDOW.x0, WINDOW.y0, WINDOW.x1, WINDOW.y1, 5);
  ctx.fill();
  ctx.fillRect(KNOB.x0, WINDOW.y0, KNOB.x1 - KNOB.x0, WINDOW.y1 - WINDOW.y0);
  ctx.globalCompositeOperation = "source-over";
  return canvas;
}

/**
 * The light's direction toward the reel for a lamp azimuth (degrees), in the
 * reel's space (x right, y down, z toward the viewer): 215°, the desk lamp's
 * default, lights it from the upper left.
 */
export function lampDirection(azimuth: number): [number, number, number] {
  const a = (azimuth * Math.PI) / 180;
  const x = Math.sin(a) * 0.55;
  const y = Math.cos(a) * 0.55;
  const z = 0.85;
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
}
