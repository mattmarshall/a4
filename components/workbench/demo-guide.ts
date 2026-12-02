/**
 * The Letters demo's guide, as a pure model (letters-demo spec, "The guide"):
 * what the visitor has done, the step to show next, and the letter-view
 * button that does it. Each signal only turns on, and a later one carries the
 * earlier steps with it, so the guide never goes back.
 */

// Type-only, so Node's test runner can load this module (demo-guide.test.ts).
import type { LetterViewControl } from "../desk-copy.ts";

export interface GuideSignals {
  /** I've read it, on the guide. */
  readonly read: boolean;
  /** Show changes turned on in the letter view. */
  readonly changes: boolean;
  /** The demo's draft was sealed, accepted or returned. */
  readonly sealed: boolean;
  /** Postmark… was opened. */
  readonly postmark: boolean;
  /** Next session… was opened. */
  readonly nextSession: boolean;
}

export type GuideSignal = keyof GuideSignals;

export const NO_SIGNALS: GuideSignals = {
  read: false,
  changes: false,
  sealed: false,
  postmark: false,
  nextSession: false,
};

/** The signals in the order of the steps they finish. */
const ORDER: readonly GuideSignal[] = ["read", "changes", "sealed", "postmark", "nextSession"];

/** The last step, "That's the loop". */
export const LAST_STEP = ORDER.length;

/** The step after the last signal that's on: 0 is "Read the draft", LAST_STEP is "That's the loop". */
export function guideStep(signals: GuideSignals): number {
  let step = 0;
  ORDER.forEach((signal, i) => {
    if (signals[signal]) step = i + 1;
  });
  return step;
}

/** The step's button in the letter view, or null where the guide's own button does it (or there's nothing left). */
export function guideTarget(step: number): LetterViewControl | null {
  switch (step) {
    case 1:
      return "showChanges";
    case 2:
      return "seal";
    case 3:
      return "postmark";
    case 4:
      return "nextSession";
    default:
      return null;
  }
}

/** The signals with `signal` on: the same object when it already was, so React skips the update. */
export function withSignal(signals: GuideSignals, signal: GuideSignal): GuideSignals {
  return signals[signal] ? signals : { ...signals, [signal]: true };
}

/** The element holding the step's words, which the lit button's `aria-describedby` names. */
export const GUIDE_STEP_ID = "demo-guide-step";
