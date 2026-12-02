import { test } from "node:test";
import assert from "node:assert/strict";
import { SpringValue } from "./spring.ts";

/** Tick at 120 Hz until it rests; returns the time it rested (ms) and the values on the way. */
function run(spring: SpringValue, limit = 2000) {
  const values: number[] = [];
  let ms = 0;
  while (spring.tick(1 / 120) && ms < limit) {
    values.push(spring.value);
    ms += 1000 / 120;
  }
  return { rested: ms, values };
}

test("a step from 0 to 1 settles within 250 ms with at most one overshoot", () => {
  const spring = new SpringValue(0, { reducedMotion: false });
  spring.set(1);
  const { rested, values } = run(spring);
  assert.ok(rested <= 250, `rested at ${rested} ms`);
  assert.equal(spring.value, 1);
  const peak = values.findIndex((v) => v > 1.001);
  assert.ok(peak >= 0, "it overshoots once");
  assert.ok(!values.slice(peak).some((v) => v < 0.999), "never swings back visibly under after overshooting");
});

test("sinking back from 1 to 0 settles within 250 ms too", () => {
  const spring = new SpringValue(1, { reducedMotion: false });
  spring.set(0);
  assert.ok(run(spring).rested <= 250);
  assert.equal(spring.moving, false);
});

test("under reduced motion it jumps to its target", () => {
  const spring = new SpringValue(0, { reducedMotion: true });
  spring.set(1);
  assert.equal(spring.value, 1);
  assert.equal(spring.moving, false);
  assert.equal(spring.tick(1 / 60), false);
});

test("a critically damped spring settles a row within 250 ms and never passes its target", () => {
  for (const to of [1, 8]) {
    const spring = new SpringValue(0, { reducedMotion: false, response: 0.15, rest: { distance: 0.01, speed: 0.5 } });
    spring.set(to);
    const { rested, values } = run(spring);
    assert.ok(rested <= 250, `${to} rows rested at ${rested} ms`);
    assert.ok(
      values.every((v) => v <= to),
      "it never passes its target",
    );
  }
});

test("a critically damped fade in settles within 250 ms, and out within 200 ms", () => {
  const rest = { distance: 0.01, speed: 0.5 };
  const fade = new SpringValue(0, { reducedMotion: false, response: 0.22, rest });
  fade.set(1);
  assert.ok(run(fade).rested <= 250);
  fade.setResponse(0.16);
  fade.set(0);
  assert.ok(run(fade).rested <= 200);
});

test("jump puts it at rest at once", () => {
  const spring = new SpringValue(0, { reducedMotion: false, response: 0.16 });
  spring.set(5);
  spring.tick(1 / 120);
  spring.jump(2);
  assert.equal(spring.value, 2);
  assert.equal(spring.moving, false);
});
