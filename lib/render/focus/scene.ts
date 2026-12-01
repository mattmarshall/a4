/**
 * The line focus in the 3D scene (line-focus spec), as pure geometry so Node
 * tests it:
 * - a strip laid out on screen (layout.ts) is lifted to one view depth, a
 *   little nearer the eye than its slot, so it stands square to the screen;
 * - its shadow falls along the lamp onto the slot's plane;
 * - the vertices the renderer draws: the strip, four side faces joining it
 *   to its slot, and the shadow;
 * - the pointer's ray against a strip, for pressing it.
 */

import { type Camera, projectToNdc, rayFromNdc } from "../paper/camera.ts";
import type { Vec3 } from "../paper/deform.ts";
import type { Point, StripRect } from "./layout.ts";

/** How far a strip stands nearer the eye than its slot, in mm. */
const LIFT_MM = 40;
/** The camera's near plane (camera.ts), and the closest a strip comes to it, as a multiple. */
const NEAR = 10;
const NEAR_MARGIN = 1.2;

/** Four corners: top-left, top-right, bottom-right, bottom-left. */
export type Quad3 = readonly [Vec3, Vec3, Vec3, Vec3];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

/** The camera looks at the desk's origin: its forward direction. */
function forward(cam: Camera): Vec3 {
  return normalize(scale(cam.eye, -1));
}

/** A point's depth along the camera's forward direction, in mm. */
export function viewDepth(cam: Camera, p: Vec3): number {
  return dot(sub(p, cam.eye), forward(cam));
}

/** A world point on screen, in CSS px from the canvas's top-left. */
export function toScreen(cam: Camera, css: { w: number; h: number }, p: Vec3): Point {
  const [x, y] = projectToNdc(cam, p);
  return { x: ((x + 1) / 2) * css.w, y: ((1 - y) / 2) * css.h };
}

/** The world point at view depth `depth` under a screen point (CSS px). */
function atDepth(cam: Camera, css: { w: number; h: number }, p: Point, depth: number): Vec3 {
  const { origin, dir } = rayFromNdc(cam, (p.x / css.w) * 2 - 1, 1 - (p.y / css.h) * 2);
  const f = forward(cam);
  const t = (depth - dot(sub(origin, cam.eye), f)) / dot(dir, f);
  return add(origin, scale(dir, t));
}

/** The depth a strip lifts to from a slot centered at `center`: LIFT_MM nearer, but clear of the near plane. */
export function stripDepth(cam: Camera, center: Vec3): number {
  return Math.max(viewDepth(cam, center) - LIFT_MM, NEAR * NEAR_MARGIN);
}

/** A strip's corners in the scene: its screen rectangle, all at one depth, so it's square to the screen. */
export function liftedQuad(cam: Camera, css: { w: number; h: number }, rect: StripRect, depth: number): Quad3 {
  const at = (x: number, y: number) => atDepth(cam, css, { x, y }, depth);
  return [
    at(rect.x, rect.y),
    at(rect.x + rect.w, rect.y),
    at(rect.x + rect.w, rect.y + rect.h),
    at(rect.x, rect.y + rect.h),
  ];
}

/** The quad between a slot (`t` = 0) and its lifted strip (`t` = 1). */
export function quadAt(slot: Quad3, lifted: Quad3, t: number): Quad3 {
  return [
    lerp(slot[0], lifted[0], t),
    lerp(slot[1], lifted[1], t),
    lerp(slot[2], lifted[2], t),
    lerp(slot[3], lifted[3], t),
  ];
}

/** Corner `i` of a quad, counting round from the top-left (wrapping). */
const corner = (q: Quad3, i: number): Vec3 => q[i % 4] ?? q[0];

/** A quad's center. */
export function center(q: Quad3): Vec3 {
  return scale(add(add(q[0], q[1]), add(q[2], q[3])), 0.25);
}

/** The slot's plane: a point on it and its normal, facing up off the paper. */
export function slotPlane(slot: Quad3): { point: Vec3; normal: Vec3 } {
  let n = normalize(cross(sub(slot[3], slot[0]), sub(slot[1], slot[0])));
  if (n[1] < 0) n = scale(n, -1);
  return { point: center(slot), normal: n };
}

/** Each corner of `q` cast along the light (toward `light`) onto the plane, lifted `offset` mm off it. */
export function shadowQuad(q: Quad3, light: Vec3, plane: { point: Vec3; normal: Vec3 }, offset = 0.3): Quad3 {
  const l = normalize(light);
  const facing = Math.max(dot(l, plane.normal), 0.05);
  const cast = (p: Vec3) => {
    const height = dot(sub(p, plane.point), plane.normal);
    return add(sub(p, scale(l, height / facing)), scale(plane.normal, offset));
  };
  return [cast(q[0]), cast(q[1]), cast(q[2]), cast(q[3])];
}

/**
 * Where a ray meets a quad, as (u, v) across it from its top-left corner
 * (u along the top edge, v down the left), and how far along the ray; null
 * when it misses. The quad is taken as the parallelogram on its top-left,
 * top-right, and bottom-left corners, which a settled strip is exactly.
 */
export function hitQuad(origin: Vec3, dir: Vec3, q: Quad3): { u: number; v: number; distance: number } | null {
  const e1 = sub(q[1], q[0]);
  const e2 = sub(q[3], q[0]);
  const n = cross(e1, e2);
  const denom = dot(dir, n);
  if (Math.abs(denom) < 1e-9) return null;
  const distance = dot(sub(q[0], origin), n) / denom;
  if (distance <= 0) return null;
  const p = sub(add(origin, scale(dir, distance)), q[0]);
  // Solve p = u·e1 + v·e2 in the quad's plane.
  const d11 = dot(e1, e1);
  const d12 = dot(e1, e2);
  const d22 = dot(e2, e2);
  const p1 = dot(p, e1);
  const p2 = dot(p, e2);
  const det = d11 * d22 - d12 * d12;
  if (Math.abs(det) < 1e-12) return null;
  const u = (p1 * d22 - p2 * d12) / det;
  const v = (p2 * d11 - p1 * d12) / det;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return { u, v, distance };
}

/** One strip as the renderer draws it. */
export interface SceneStrip {
  /** The slot's corners on the paper, and the strip's lifted corners. */
  readonly slot: Quad3;
  readonly lifted: Quad3;
  /** How far it has risen: 0 in its slot, 1 up. */
  readonly t: number;
  /** The way back to the eye from the strip, its face's normal once up. */
  readonly toEye: Vec3;
}

/** Floats per focus vertex: position (3), normal (3), uv (2), alpha (1). */
export const FOCUS_FLOATS = 9;
/** Vertices per strip, in draw order: its shadow (6), the strip (6), and four side faces (24). */
export const FOCUS_VERTICES = { shadow: 6, strip: 6, faces: 24 } as const;
const PER_STRIP = FOCUS_VERTICES.shadow + FOCUS_VERTICES.strip + FOCUS_VERTICES.faces;

/** How dark a strip's shadow is, fully up; the side faces' fill. */
const SHADOW_ALPHA = 0.2;
const FACE_ALPHA = 0.07;

/**
 * The vertices for every strip, `PER_STRIP` each, in the order the renderer
 * draws them. Uv runs 0 to 1 across each quad; alpha carries the shadow's
 * darkness and the faces' fill, both growing as the strip rises.
 */
export function focusVertices(strips: readonly SceneStrip[], light: Vec3): Float32Array {
  const out = new Float32Array(strips.length * PER_STRIP * FOCUS_FLOATS);
  let o = 0;
  const vertex = (p: Vec3, n: Vec3, u: number, v: number, a: number) => {
    out.set([p[0], p[1], p[2], n[0], n[1], n[2], u, v, a], o);
    o += FOCUS_FLOATS;
  };
  /** Two triangles over a quad, with uv 0 to 1 from its first corner. */
  const quad = (q: Quad3, n: Vec3, a: number) => {
    vertex(q[0], n, 0, 0, a);
    vertex(q[1], n, 1, 0, a);
    vertex(q[2], n, 1, 1, a);
    vertex(q[0], n, 0, 0, a);
    vertex(q[2], n, 1, 1, a);
    vertex(q[3], n, 0, 1, a);
  };
  for (const s of strips) {
    const rise = Math.min(Math.max(s.t, 0), 1);
    const q = quadAt(s.slot, s.lifted, s.t);
    const plane = slotPlane(s.slot);
    quad(shadowQuad(q, light, plane), plane.normal, SHADOW_ALPHA * rise);
    // The strip turns from the paper's normal to face the eye as it rises.
    quad(q, normalize(lerp(plane.normal, s.toEye, rise)), 1);
    // The side faces, slot edge to strip edge: top, right, bottom, left.
    for (let i = 0; i < 4; i++) {
      const face: Quad3 = [corner(s.slot, i), corner(s.slot, i + 1), corner(q, i + 1), corner(q, i)];
      quad(face, plane.normal, FACE_ALPHA * rise);
    }
  }
  return out;
}

/** Each strip's first vertex in `focusVertices`, for drawing its parts. */
export function stripVertexStart(index: number, part: keyof typeof FOCUS_VERTICES): number {
  const base = index * PER_STRIP;
  if (part === "shadow") return base;
  if (part === "strip") return base + FOCUS_VERTICES.shadow;
  return base + FOCUS_VERTICES.shadow + FOCUS_VERTICES.strip;
}
