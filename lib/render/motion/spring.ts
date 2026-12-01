/**
 * The desk style's mechanical motion (desk-style spec): one damped spring,
 * shared by the reel's roll and the line focus's lift. It settles within
 * 250 ms with at most one overshoot (stiffness 2500 and damping 70 per
 * second, so ζ ≈ 0.7). DOM-free, so Node tests it.
 */

/** Stiffness and damping per second. */
const STIFFNESS = 2500;
const DAMPING = 70;
/** The longest step integrated at once, in seconds: small fixed steps keep the spring stable. */
const SUBSTEP = 1 / 240;
/** A frame longer than this (a background tab) is treated as this long. */
const MAX_FRAME = 0.1;

/** Advance `value` (moving at `velocity` per second) toward `target` by `dt` seconds. */
export function springStep(value: number, velocity: number, target: number, dt: number): [number, number] {
  let x = value;
  let v = velocity;
  let left = Math.min(dt, MAX_FRAME);
  while (left > 0) {
    const h = Math.min(left, SUBSTEP);
    v += (-STIFFNESS * (x - target) - DAMPING * v) * h;
    x += v * h;
    left -= h;
  }
  return [x, v];
}

/** Whether a spring is at rest: within `distance` of its target, moving slower than `speed` per second. */
export function springAtRest(
  value: number,
  velocity: number,
  target: number,
  rest: { readonly distance: number; readonly speed: number },
): boolean {
  return Math.abs(value - target) < rest.distance && Math.abs(velocity) < rest.speed;
}

/** A value that springs to each target it's given, or jumps there under reduced motion. */
export class SpringValue {
  value: number;
  #velocity = 0;
  #target: number;
  readonly #reduced: boolean;
  readonly #rest: { readonly distance: number; readonly speed: number };

  constructor(
    value: number,
    options: { readonly reducedMotion: boolean; readonly rest?: { readonly distance: number; readonly speed: number } },
  ) {
    this.value = value;
    this.#target = value;
    this.#reduced = options.reducedMotion;
    this.#rest = options.rest ?? { distance: 0.001, speed: 0.01 };
  }

  get target(): number {
    return this.#target;
  }

  /** Whether it's still on its way to its target. */
  get moving(): boolean {
    return this.value !== this.#target;
  }

  /** Spring toward `target` from where it is, keeping its speed; under reduced motion, jump there. */
  set(target: number): void {
    this.#target = target;
    if (this.#reduced) {
      this.value = target;
      this.#velocity = 0;
    }
  }

  /** Advance by `dt` seconds. Returns whether it's still moving. */
  tick(dt: number): boolean {
    if (!this.moving) return false;
    [this.value, this.#velocity] = springStep(this.value, this.#velocity, this.#target, dt);
    if (springAtRest(this.value, this.#velocity, this.#target, this.#rest)) {
      this.value = this.#target;
      this.#velocity = 0;
    }
    return this.moving;
  }
}
