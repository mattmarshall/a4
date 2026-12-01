/**
 * The margin reel (margin-reel spec): an art deco drum of names that turns
 * with the wheel, a drag, or a click above or below, and reports a name only
 * at rest. It renders in WebGPU on the 3D sheets' device, or in Canvas 2D
 * without it, and it loads on first use (scripts/check-bundle.ts keeps it off
 * the home page's first load).
 */

import { A4_SHEET_TAG } from "../element/contract.ts";
import { browserGpu, type GpuProvider } from "../paper/gpu.ts";
import { FallbackReel } from "./fallback.ts";
import { AXIS_Y, displayFont, REEL_H, REEL_W } from "./layout.ts";
import { ReelMotion, wheelIsReels, wheelPixels } from "./motion.ts";
import { GpuReel } from "./scene.ts";

export interface ReelOptions {
  /** The names around the drum, in order. */
  readonly names: readonly string[];
  /** The name showing at first. */
  readonly index: number;
  /** The desk lamp's azimuth in degrees. */
  readonly light: number;
  /** Called with a name's index when the drum comes to rest on a new one. */
  readonly choose: (index: number) => void;
}

export interface Reel {
  /** Turn to `index` (the select changed), the short way round. */
  show(index: number): void;
  /** Light the reel from the lamp at `azimuth`. */
  setLight(azimuth: number): void;
  /** "3d" or "2d": the rendering in use. */
  readonly rendering: "3d" | "2d";
  dispose(): void;
}

function isGpuProvider(value: unknown): value is GpuProvider {
  return typeof value === "object" && value !== null && "device" in value && typeof value.device === "function";
}

/** The 3D sheets' GPU provider when <a4-sheet> is registered, so the reel shares their device. */
function sheetGpu(): GpuProvider {
  const sheet = customElements.get(A4_SHEET_TAG);
  const gpu: unknown = sheet && "gpu" in sheet ? sheet.gpu : undefined;
  return isGpuProvider(gpu) ? gpu : browserGpu();
}

/** Wait for the display face (up to 1.5 s), so engraved names don't bake in a fallback face. */
async function fontsReady(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.race([
    document.fonts.load(`600 26px ${displayFont()}`).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
}

/** Wheel events anywhere, so a desk scroll passing over the reel keeps scrolling the desk. */
let lastWheelAt = 0;
let lastWheelOnReel = false;
let tracking = 0;
const trackWheel = (e: WheelEvent) => {
  lastWheelAt = performance.now();
  lastWheelOnReel = e.target instanceof Element && e.target.closest("[data-reel]") !== null;
};

export async function createReel(canvas: HTMLCanvasElement, options: ReelOptions): Promise<Reel> {
  await fontsReady();
  let renderer: { draw(angle: number, light: number): void; dispose?(): void };
  let rendering: "3d" | "2d" = "3d";
  try {
    renderer = await GpuReel.create(canvas, sheetGpu(), options.names);
  } catch {
    rendering = "2d";
    renderer = new FallbackReel(canvas, options.names);
  }
  canvas.style.width = `${REEL_W}px`;
  canvas.style.height = `${REEL_H}px`;
  canvas.dataset.reel = "";

  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const motion = new ReelMotion({
    count: options.names.length,
    index: options.index,
    reducedMotion: reduced,
    choose: options.choose,
  });
  let light = options.light;
  let frame = 0;
  let last = 0;

  const draw = () => renderer.draw(motion.angle, light);
  const loop = (now: number) => {
    const dt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const more = motion.tick(now, dt);
    draw();
    frame = more ? requestAnimationFrame(loop) : 0;
    if (!more) last = 0;
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(loop);
  };

  // Input: the wheel and a drag turn the drum by their own distance; a click above or below steps one name.
  const local = (e: PointerEvent | WheelEvent) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) * REEL_W) / rect.width, y: ((e.clientY - rect.top) * REEL_H) / rect.height };
  };
  const onWheel = (e: WheelEvent) => {
    if (!wheelIsReels(lastWheelAt, lastWheelOnReel, performance.now())) return;
    e.preventDefault();
    motion.wheel(wheelPixels(e.deltaY, e.deltaMode), performance.now());
    draw();
    wake();
  };
  let press: { y: number; moved: boolean } | null = null;
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone (a canceled touch, a synthetic event): drag without capture.
    }
    press = { y: local(e).y, moved: false };
    motion.dragStart(local(e).y);
    canvas.style.cursor = "grabbing";
    wake();
  };
  const onMove = (e: PointerEvent) => {
    if (!press) return;
    const { y } = local(e);
    if (Math.abs(y - press.y) > 2) press.moved = true;
    motion.dragMove(y);
    draw();
  };
  const onUp = (e: PointerEvent) => {
    if (!press) return;
    const moved = press.moved;
    press = null;
    canvas.style.cursor = "grab";
    motion.dragEnd();
    if (!moved) {
      const { y } = local(e);
      if (y < AXIS_Y - 10) motion.step(-1);
      else if (y > AXIS_Y + 10) motion.step(1);
    }
    wake();
  };
  canvas.style.cursor = "grab";
  canvas.style.touchAction = "none";
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  if (tracking++ === 0) window.addEventListener("wheel", trackWheel, { capture: true, passive: true });
  draw();

  return {
    rendering,
    show(index: number) {
      motion.show(index);
      draw();
      wake();
    },
    setLight(azimuth: number) {
      if (azimuth === light) return;
      light = azimuth;
      draw();
    },
    dispose() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      if (--tracking === 0) window.removeEventListener("wheel", trackWheel, { capture: true });
      renderer.dispose?.();
    },
  };
}
