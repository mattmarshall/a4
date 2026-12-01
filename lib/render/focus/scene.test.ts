import { test } from "node:test";
import assert from "node:assert/strict";
import { camera, rayFromNdc } from "../paper/camera.ts";
import { A4, deform, FLAT, type Vec3 } from "../paper/deform.ts";
import { lightDirection } from "../paper/uniforms.ts";
import {
  FOCUS_FLOATS,
  focusVertices,
  hitQuad,
  liftedQuad,
  type Quad3,
  shadowQuad,
  slotPlane,
  stripDepth,
  toScreen,
  viewDepth,
} from "./scene.ts";

const css = { w: 900, h: 600 };
const cam = camera({ tilt: 32, yaw: 20, aspect: css.w / css.h, paper: A4 });

/** A row-sized slot on the flat paper, 20 mm down from the top, its corners from the deformation. */
function slot(): Quad3 {
  const at = (x: number, y: number): Vec3 => deform(x, y, FLAT, A4).world;
  return [at(20, 40), at(150, 40), at(150, 45), at(20, 45)];
}

const rect = { x: 200, y: 120, w: 420, h: 40, cellPx: 24, below: false };

test("a lifted strip projects to a level rectangle on a tilted, turned sheet", () => {
  const depth = stripDepth(cam, slot()[0]);
  const q = liftedQuad(cam, css, rect, depth);
  const [tl, tr, br, bl] = q.map((p) => toScreen(cam, css, p));
  // The camera's matrices are 32-bit floats: within a hundredth of a pixel.
  const close = (a: number, b: number) => Math.abs(a - b) < 0.01;
  assert.ok(tl && tr && br && bl);
  assert.ok(close(tl.y, tr.y) && close(bl.y, br.y), "top and bottom edges are level");
  assert.ok(close(tl.x, bl.x) && close(tr.x, br.x), "left and right edges are upright");
  assert.ok(close(tl.x, rect.x) && close(tl.y, rect.y) && close(br.x, rect.x + rect.w) && close(br.y, rect.y + rect.h));
  // All four corners at one depth: parallel to the image plane, nearer the eye than the slot.
  for (const p of q) assert.ok(Math.abs(viewDepth(cam, p) - depth) < 1e-6);
  assert.ok(depth < viewDepth(cam, slot()[0]));
});

test("the strip's shadow lands on the slot's plane, away from the light", () => {
  const s = slot();
  const plane = slotPlane(s);
  const q = liftedQuad(cam, css, rect, stripDepth(cam, s[0]));
  const light = lightDirection(90, 52);
  const shadow = shadowQuad(q, light, plane, 0);
  for (const p of shadow) {
    const height =
      (p[0] - plane.point[0]) * plane.normal[0] +
      (p[1] - plane.point[1]) * plane.normal[1] +
      (p[2] - plane.point[2]) * plane.normal[2];
    assert.ok(Math.abs(height) < 1e-6, "on the plane");
  }
  // Light from +x (azimuth 90°): the shadow falls toward -x of the strip.
  assert.ok((shadow[0]?.[0] ?? 0) < (q[0]?.[0] ?? 0));
});

test("a ray through a strip's cell hits it at that cell", () => {
  const q = liftedQuad(cam, css, rect, stripDepth(cam, slot()[0]));
  const px = { x: rect.x + rect.w * 0.25, y: rect.y + rect.h * 0.5 };
  const { origin, dir } = rayFromNdc(cam, (px.x / css.w) * 2 - 1, 1 - (px.y / css.h) * 2);
  const hit = hitQuad(origin, dir, q);
  assert.ok(hit);
  assert.ok(Math.abs(hit.u - 0.25) < 1e-4 && Math.abs(hit.v - 0.5) < 1e-4);
  const miss = rayFromNdc(cam, ((rect.x - 10) / css.w) * 2 - 1, 1 - (px.y / css.h) * 2);
  assert.equal(hitQuad(miss.origin, miss.dir, q), null);
});

test("each strip draws its shadow, itself, and four faces, fading in as it rises", () => {
  const s = slot();
  const lifted = liftedQuad(cam, css, rect, stripDepth(cam, s[0]));
  const toEye: Vec3 = [0, 1, 0];
  const resting = focusVertices([{ slot: s, lifted, t: 0, toEye }], lightDirection(215, 52));
  const up = focusVertices([{ slot: s, lifted, t: 1, toEye }], lightDirection(215, 52));
  assert.equal(up.length, 36 * FOCUS_FLOATS);
  const alpha = (v: Float32Array, i: number) => v[i * FOCUS_FLOATS + 8] ?? -1;
  assert.equal(alpha(resting, 0), 0, "no shadow in the slot");
  assert.ok(alpha(up, 0) > 0, "a shadow once up");
  assert.ok(alpha(up, 12) > 0 && alpha(resting, 12) === 0, "faces fade in");
  assert.equal(alpha(up, 6), 1, "the strip itself is opaque");
});
