/**
 * The foci a sheet has lifted, and how far each has risen (line-focus spec):
 * a lift of 0 rests in its slot and 1 is fully up. A new focus rises on the
 * desk's spring; one no longer given sinks back, then goes. A focus given
 * again keeps rising from where it is. DOM-free, so Node tests it.
 */

import { SpringValue } from "../motion/spring.ts";

export interface LiftFocus {
  readonly rows: readonly [number, number];
  readonly emphasis: "primary" | "related";
}

export interface LiftedRun extends LiftFocus {
  /** The run's rows and emphasis, as one string. */
  readonly key: string;
  readonly lift: SpringValue;
}

const keyOf = (f: LiftFocus) => `${f.emphasis}:${f.rows[0]}-${f.rows[1]}`;
const rank = (f: LiftFocus) => (f.emphasis === "primary" ? 0 : 1);
const NONE: readonly LiftFocus[] = [];

/** The foci set for `stored.text`, while the sheet still holds that text; none otherwise. */
export function fociForText(
  stored: { readonly text: string; readonly foci: readonly LiftFocus[] } | null,
  text: string,
): readonly LiftFocus[] {
  return stored && stored.text === text ? stored.foci : NONE;
}

export class Lifts {
  #runs: LiftedRun[] = [];
  readonly #reducedMotion: () => boolean;

  constructor(reducedMotion: () => boolean) {
    this.#reducedMotion = reducedMotion;
  }

  /** Lift `foci`, and let any other run sink. */
  set(foci: readonly LiftFocus[]): void {
    const wanted = new Map(foci.map((f) => [keyOf(f), f]));
    for (const run of this.#runs) run.lift.set(wanted.has(run.key) ? 1 : 0);
    for (const [key, f] of wanted) {
      if (this.#runs.some((r) => r.key === key)) continue;
      const lift = new SpringValue(0, { reducedMotion: this.#reducedMotion() });
      lift.set(1);
      this.#runs.push({ key, rows: [f.rows[0], f.rows[1]], emphasis: f.emphasis, lift });
    }
    this.#dropSunk();
  }

  /** Advance every run by `dt` seconds. Returns whether any is still moving. */
  tick(dt: number): boolean {
    for (const run of this.#runs) run.lift.tick(dt);
    this.#dropSunk();
    return this.moving;
  }

  get moving(): boolean {
    return this.#runs.some((r) => r.lift.moving);
  }

  /** The runs up or on their way, primary first. */
  get runs(): readonly LiftedRun[] {
    return [...this.#runs].sort((a, b) => rank(a) - rank(b));
  }

  /** The primary run, if it's fully up and still. */
  get settledPrimary(): LiftedRun | null {
    const p = this.#runs.find((r) => r.emphasis === "primary" && r.lift.target === 1);
    return p && !p.lift.moving ? p : null;
  }

  /** Runs that have sunk all the way back go. */
  #dropSunk(): void {
    this.#runs = this.#runs.filter((r) => r.lift.target === 1 || r.lift.moving);
  }
}
