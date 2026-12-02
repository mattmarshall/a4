/**
 * Rendering: the <a4-sheet> element and its contract (attributes and events),
 * the painter (paint/, by layer), the paper (deformation, picking, and the
 * WebGPU renderer), and the palette they share. The element's code loads on
 * demand: take its types from here, and register it with
 * `defineSheetElement()`.
 */

export type { A4Plane, A4SheetElement } from "./element/a4-sheet.ts";
export {
  A4_EVENTS,
  ATTRIBUTES,
  modelLens,
  toAttributes,
  type A4AttributeName,
  type A4Bounds,
  type A4Highlight,
  type A4MarkDetail,
  type A4Marks,
  type A4Render,
  type A4RenderRequest,
  type A4Spotlight,
  type A4ViewChange,
  type LensAttr,
  type NumberAttribute,
} from "./element/contract.ts";
export { FLAT, withPose, type Pose } from "./paper/deform.ts";
export { heatFill } from "./paint/heat.ts";
/** The desk style's spring, which the line focus's lens moves on. */
export { SpringValue } from "./motion/spring.ts";
/** The sheet's colors, for marks the app hands the sheet (CSS reads them as --a4-* properties). */
export { PALETTE } from "./palette.ts";
/** The margin reel's handle; its code loads on first use (`import("@/lib/render/reel")`). */
export type { Reel } from "./reel/index.ts";

/** Load the element's code and register <a4-sheet>; safe to call more than once. */
export async function defineSheetElement(): Promise<void> {
  const { defineA4Sheet } = await import("./element/a4-sheet.ts");
  defineA4Sheet();
}
