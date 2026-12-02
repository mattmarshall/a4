import { test } from "node:test";
import assert from "node:assert/strict";
import { type GuideSignals, guideStep, guideTarget, LAST_STEP, NO_SIGNALS, withSignal } from "./demo-guide.ts";

const on = (...signals: (keyof GuideSignals)[]) => signals.reduce(withSignal, NO_SIGNALS);

test("the steps in order, each lighting the button that does it", () => {
  const steps: [GuideSignals, number, string | null][] = [
    [NO_SIGNALS, 0, null],
    [on("read"), 1, "showChanges"],
    [on("read", "changes"), 2, "seal"],
    [on("read", "changes", "sealed"), 3, "postmark"],
    [on("read", "changes", "sealed", "postmark"), 4, "nextSession"],
    [on("read", "changes", "sealed", "postmark", "nextSession"), 5, null],
  ];
  for (const [signals, step, target] of steps) {
    assert.equal(guideStep(signals), step);
    assert.equal(guideTarget(step), target);
  }
  assert.equal(LAST_STEP, 5);
});

test("skipping ahead: sealing first lands on Read the postmark", () => {
  assert.equal(guideStep(on("sealed")), 3);
  assert.equal(guideTarget(3), "postmark");
});

test("Show changes before I've read it moves past reading", () => {
  assert.equal(guideStep(on("changes")), 2);
});

test("returning a letter counts as sealing: the signal is the draft's postmark, whichever the verdict", () => {
  // The Workbench sets `sealed` when the draft is no longer a draft, so a returned letter gives the same step.
  assert.equal(guideStep(on("read", "changes", "sealed")), 3);
});

test("the last step lights nothing", () => {
  assert.equal(guideTarget(LAST_STEP), null);
  assert.equal(guideTarget(0), null, "reading is done with the guide's own button");
});

test("a signal turns on once and never off", () => {
  const read = withSignal(NO_SIGNALS, "read");
  assert.equal(withSignal(read, "read"), read, "the same object, so React skips the update");
  assert.equal(NO_SIGNALS.read, false, "the starting signals aren't changed");
});
