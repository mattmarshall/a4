import { test } from "node:test";
import assert from "node:assert/strict";
import { fociForText, Lifts } from "./lift.ts";

const line = (row: number, emphasis: "primary" | "related" = "primary") => ({ rows: [row, row] as const, emphasis });

/** The settled primary's key (a call, so a check before it doesn't narrow it). */
const settledKey = (lifts: Lifts) => lifts.settledPrimary?.key;

/** Tick at 60 Hz until still; returns the milliseconds it took. */
function settle(lifts: Lifts): number {
  let ms = 0;
  while (lifts.tick(1 / 60) && ms < 2000) ms += 1000 / 60;
  return ms;
}

test("a focus rises within 250 ms and is then the settled primary", () => {
  const lifts = new Lifts(() => false);
  lifts.set([line(9)]);
  assert.equal(settledKey(lifts), undefined, "not settled while rising");
  assert.ok(settle(lifts) <= 250);
  assert.equal(settledKey(lifts), "primary:9-9");
  assert.equal(lifts.moving, false);
});

test("a focus no longer given sinks back within 250 ms, then goes", () => {
  const lifts = new Lifts(() => false);
  lifts.set([line(9)]);
  settle(lifts);
  lifts.set([line(10)]);
  assert.deepEqual(
    lifts.runs.map((r) => r.key),
    ["primary:9-9", "primary:10-10"],
  );
  assert.ok(settle(lifts) <= 250);
  assert.deepEqual(
    lifts.runs.map((r) => r.key),
    ["primary:10-10"],
  );
});

test("under reduced motion a focus is up at once", () => {
  const lifts = new Lifts(() => true);
  lifts.set([line(9), line(12, "related")]);
  assert.equal(lifts.moving, false);
  assert.equal(settledKey(lifts), "primary:9-9");
  lifts.set([]);
  assert.deepEqual(lifts.runs, []);
});

test("the primary comes first", () => {
  const lifts = new Lifts(() => true);
  lifts.set([line(12, "related"), line(20)]);
  assert.deepEqual(
    lifts.runs.map((r) => r.emphasis),
    ["primary", "related"],
  );
});

test("foci for another text are ignored", () => {
  const stored = { text: "one\ntwo", foci: [line(1)] };
  assert.deepEqual(fociForText(stored, "one\ntwo"), [line(1)]);
  assert.deepEqual(fociForText(stored, "one\ntwo!"), []);
  assert.deepEqual(fociForText(null, "one"), []);
});
