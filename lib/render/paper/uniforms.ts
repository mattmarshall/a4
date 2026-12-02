/**
 * The paper shader's uniform block, packed in TypeScript. The offsets are
 * named here and mirrored by the WGSL `Uniforms` struct in shader.ts; a test
 * parses that struct and checks every offset. The pose isn't here: the paper
 * is deformed on the CPU, so the shader never sees it.
 */

import type { Vec3 } from "./deform.ts";

/** Offsets in floats (4 bytes) of each member of the WGSL `Uniforms` struct. */
export const UNIFORM_OFFSETS = {
  /** mat4x4f: the camera's view-projection matrix. */
  viewProj: 0,
  /** vec4f: the eye position (w = 1). */
  eye: 16,
  /** vec4f: xyz is the direction toward the light. */
  lightDir: 20,
  /** vec4f: how much the shadow of lifted paper (x) and the contact shadow around resting paper (y) darken the desk. */
  shadow: 24,
  /** vec4f: the sheet's width and height in mm (xy). */
  paper: 28,
  /** vec4f: the box on the desk where the sheet rests, x0, z0, x1, z1 in mm; x1 < x0 when it doesn't. */
  footprint: 32,
  /**
   * vec4f: the line focus's spotlight (line-focus spec): how much the page is
   * shaded (x, 0 to 1 of the full shade), and the unshaded band's top (y) and
   * bottom (z) and its soft edge (w), in mm down the paper.
   */
  shade: 36,
} as const;

/** The block's size in floats. */
export const UNIFORM_FLOATS = 40;

export interface UniformInput {
  readonly viewProj: Float32Array;
  readonly eye: Vec3;
  /** Unit direction toward the light. */
  readonly light: Vec3;
  /** How much the shadow of lifted paper darkens the desk, 0 to 1. */
  readonly shadow: number;
  /** How much the contact shadow around resting paper darkens the desk, 0 to 1. */
  readonly contact: number;
  /** The sheet's width and height in mm. */
  readonly paper: { readonly w: number; readonly h: number };
  /** Where the sheet rests on the desk (`restingFootprint`), or null. */
  readonly footprint: readonly [number, number, number, number] | null;
  /** The spotlight: the shade's amount, and the unshaded band in mm (top, bottom; equal for none), or null for no shade. */
  readonly shade: { readonly amount: number; readonly top: number; readonly bottom: number } | null;
}

/** The spotlight band's soft edge, in mm. */
export const SHADE_EDGE = 0.3;

/** A footprint the shader reads as none: x1 < x0. */
const NO_FOOTPRINT = [1, 1, 0, 0] as const;

export function packUniforms(input: UniformInput): Float32Array {
  const data = new Float32Array(UNIFORM_FLOATS);
  data.set(input.viewProj.subarray(0, 16), UNIFORM_OFFSETS.viewProj);
  data.set([...input.eye, 1], UNIFORM_OFFSETS.eye);
  data.set([...input.light, 0], UNIFORM_OFFSETS.lightDir);
  data.set([input.shadow, input.contact, 0, 0], UNIFORM_OFFSETS.shadow);
  data.set([input.paper.w, input.paper.h, 0, 0], UNIFORM_OFFSETS.paper);
  data.set(input.footprint ?? NO_FOOTPRINT, UNIFORM_OFFSETS.footprint);
  const shade = input.shade;
  data.set(shade ? [shade.amount, shade.top, shade.bottom, SHADE_EDGE] : [0, 0, 0, SHADE_EDGE], UNIFORM_OFFSETS.shade);
  return data;
}

/** Unit direction toward a light at `azimuth` degrees around the desk and `elevation` degrees above it. */
export function lightDirection(azimuth: number, elevation: number): Vec3 {
  const az = (azimuth * Math.PI) / 180;
  const el = (elevation * Math.PI) / 180;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
}
