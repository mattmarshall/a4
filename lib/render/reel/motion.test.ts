import { test } from "node:test";
import assert from "node:assert/strict";
import { indexAt, PX_PER_NAME, ReelMotion, STEP, WHEEL_IDLE_MS, wheelIsReels, wheelPixels } from "./motion.ts";

/** Run frames of `dt` ms from `start` until the reel rests; returns the time it rested and its angles. */
function run(reel: ReelMotion, start: number, dt = 1000 / 120, limit = 2000) {
  const angles: number[] = [];
  let now = start;
  while (reel.tick(now, dt / 1000) && now - start < limit) {
    angles.push(reel.angle);
    now += dt;
  }
  return { rested: now, angles };
}

test("a click on the next name settles within 250 ms, with at most one overshoot", () => {
  const chosen: number[] = [];
  const reel = new ReelMotion({ count: 4, index: 0, reducedMotion: false, choose: (i) => chosen.push(i) });
  reel.step(1);
  const { rested, angles } = run(reel, 0);
  assert.ok(rested <= 250, `rested at ${rested} ms`);
  assert.equal(reel.angle, STEP);
  const over = angles.filter((a) => a > STEP + 0.05).length > 0;
  const backUnder = angles.findIndex((a, i) => i > 0 && a < STEP - 0.05 && angles.slice(0, i).some((x) => x > STEP));
  assert.ok(over, "it overshoots once");
  assert.equal(backUnder, -1, "never swings back under after overshooting");
  assert.deepEqual(chosen, [1]);
});

test("past Changes comes Shape: the drum wraps", () => {
  const chosen: number[] = [];
  const reel = new ReelMotion({ count: 4, index: 3, reducedMotion: false, choose: (i) => chosen.push(i) });
  reel.wheel(PX_PER_NAME, 0);
  run(reel, WHEEL_IDLE_MS);
  assert.deepEqual(chosen, [0]);
  assert.equal(reel.index, 0);
});

test("five names' worth of wheel in 250 ms turns as fast as the wheel, and lands five names on", () => {
  const chosen: number[] = [];
  const reel = new ReelMotion({ count: 4, index: 0, reducedMotion: false, choose: (i) => chosen.push(i) });
  const events = 15;
  for (let i = 0; i < events; i++) {
    reel.wheel((5 * PX_PER_NAME) / events, (i * 250) / events);
    // The drum follows each event at once.
    assert.ok(Math.abs(reel.angle - ((i + 1) * 5 * STEP) / events) < 1e-9);
    reel.tick((i * 250) / events, 1 / 60);
  }
  assert.equal(chosen.length, 0, "nothing is chosen while it spins");
  run(reel, 250 + WHEEL_IDLE_MS);
  assert.deepEqual(chosen, [1], "five names on from Shape is Cost, reported once");
});

test("line-mode wheel deltas count 16 px a line", () => {
  assert.equal(wheelPixels(3, 1), 48);
  assert.equal(wheelPixels(-40, 0), -40);
  assert.equal(wheelPixels(1, 2), 400);
});

test("no motion after input stops beyond settling, and nothing reported mid-drag", () => {
  const chosen: number[] = [];
  const reel = new ReelMotion({ count: 4, index: 0, reducedMotion: false, choose: (i) => chosen.push(i) });
  reel.dragStart(100);
  reel.dragMove(100 - 2.2 * PX_PER_NAME);
  assert.ok(Math.abs(reel.angle - 2.2 * STEP) < 1e-9);
  assert.equal(reel.tick(0, 0.016), true, "held while dragging");
  assert.deepEqual(chosen, []);
  reel.dragEnd();
  const { angles } = run(reel, 0);
  assert.ok(Math.min(...angles) > 2 * STEP - 1, "it settles back to the nearest name, barely past it");
  assert.equal(reel.angle, 2 * STEP);
  assert.deepEqual(chosen, [2]);
  assert.equal(reel.tick(1000, 0.016), false, "then it stops");
});

test("under reduced motion it moves straight there", () => {
  const chosen: number[] = [];
  const reel = new ReelMotion({ count: 4, index: 0, reducedMotion: true, choose: (i) => chosen.push(i) });
  reel.step(1);
  assert.equal(reel.angle, STEP);
  assert.equal(reel.moving, false);
  assert.deepEqual(chosen, [1]);
});

test("the select turns the reel the short way round, without reporting back", () => {
  const chosen: number[] = [];
  const reel = new ReelMotion({ count: 4, index: 0, reducedMotion: true, choose: (i) => chosen.push(i) });
  reel.show(3);
  assert.equal(reel.angle, -STEP, "back one, not forward three");
  assert.deepEqual(chosen, []);
  assert.equal(indexAt(reel.angle, 4), 3);
});

test("a wheel gesture that began elsewhere passes over the reel", () => {
  assert.equal(wheelIsReels(1000, false, 1100), false, "a desk scroll 100 ms ago");
  assert.equal(wheelIsReels(1000, false, 1400), true, "a fresh gesture");
  assert.equal(wheelIsReels(1000, true, 1050), true, "the reel's own gesture continues");
});
