/**
 * The reel's motion (margin-reel spec), DOM-free: an endless drum of names,
 * FACES around, each STEP degrees. The wheel and a drag turn it by their own
 * distance, at their own speed; it adds no momentum of its own. When input
 * stops (120 ms after the last wheel event, or on release), a damped spring
 * settles it on the nearest name within 250 ms with at most one overshoot, or
 * moves it straight there under reduced motion. It reports a name only at
 * rest, so the marks change once per turn.
 */

/** Faces around the drum: the four stack names, twice. */
export const FACES = 8;
/** Degrees from one name to the next. */
export const STEP = 360 / FACES;
/** CSS px of wheel or drag that turn the drum by one name. */
export const PX_PER_NAME = 34;
/** A wheel gesture ends this long after its last event, and the spring takes over. */
export const WHEEL_IDLE_MS = 120;
/** A line-mode wheel delta, in CSS px. */
const LINE_PX = 16;
/** A page-mode wheel delta, in CSS px. */
const PAGE_PX = 400;

/** The spring: stiffness and damping per second (critically under-damped at ζ ≈ 0.7). */
const STIFFNESS = 2500;
const DAMPING = 70;
/** At rest: within this many degrees, moving slower than this many per second. */
const REST_ANGLE = 0.05;
const REST_SPEED = 0.5;

/** A wheel delta in CSS px, from DOM `deltaY` and `deltaMode` (0 px, 1 lines, 2 pages). */
export function wheelPixels(deltaY: number, deltaMode: number): number {
  if (deltaMode === 1) return deltaY * LINE_PX;
  if (deltaMode === 2) return deltaY * PAGE_PX;
  return deltaY;
}

/** The name at `index` (0 to `count` - 1) for a drum angle. */
export function indexAt(angle: number, count: number): number {
  const k = Math.round(angle / STEP);
  return ((k % count) + count) % count;
}

type Mode = "idle" | "wheel" | "drag" | "spring";

export class ReelMotion {
  /** The drum's angle in degrees, unbounded: name k faces the window at k × STEP. */
  angle: number;
  #velocity = 0;
  #target: number;
  #mode: Mode = "idle";
  #lastWheel = 0;
  #dragFrom: { readonly angle: number; readonly y: number } | null = null;
  #reported: number;
  readonly #count: number;
  readonly #reduced: boolean;
  readonly #choose: (index: number) => void;

  constructor(options: { count: number; index: number; reducedMotion: boolean; choose: (index: number) => void }) {
    this.#count = options.count;
    this.#reduced = options.reducedMotion;
    this.#choose = options.choose;
    this.angle = options.index * STEP;
    this.#target = this.angle;
    this.#reported = options.index;
  }

  /** Whether the drum is moving or held, so frames are needed. */
  get moving(): boolean {
    return this.#mode !== "idle";
  }

  /** The index shown at rest, or the one the drum is nearest. */
  get index(): number {
    return indexAt(this.angle, this.#count);
  }

  /** A wheel event: turn by its distance now. */
  wheel(pixels: number, now: number): void {
    this.angle += (pixels / PX_PER_NAME) * STEP;
    this.#velocity = 0;
    this.#mode = "wheel";
    this.#lastWheel = now;
  }

  dragStart(y: number): void {
    this.#dragFrom = { angle: this.angle, y };
    this.#velocity = 0;
    this.#mode = "drag";
  }

  /** Dragging up turns the drum forward, to the next name. */
  dragMove(y: number): void {
    if (!this.#dragFrom) return;
    this.angle = this.#dragFrom.angle + ((this.#dragFrom.y - y) / PX_PER_NAME) * STEP;
  }

  dragEnd(): void {
    this.#dragFrom = null;
    this.#settle(Math.round(this.angle / STEP));
  }

  /** One name forward (1) or back (-1): a click on the name below or above. */
  step(by: 1 | -1): void {
    const from = this.#mode === "spring" ? this.#target : this.angle;
    this.#settle(Math.round(from / STEP) + by);
  }

  /** Turn to `index` the short way round (the select changed). Reports nothing: the select already knows. */
  show(index: number): void {
    const current = Math.round((this.#mode === "spring" ? this.#target : this.angle) / STEP);
    const at = ((current % this.#count) + this.#count) % this.#count;
    let d = index - at;
    if (d > this.#count / 2) d -= this.#count;
    if (d < -this.#count / 2) d += this.#count;
    this.#reported = index;
    this.#settle(current + d);
  }

  /** Advance by `dt` seconds at time `now` (ms). Returns whether another frame is needed. */
  tick(now: number, dt: number): boolean {
    if (this.#mode === "wheel" && now - this.#lastWheel >= WHEEL_IDLE_MS) this.#settle(Math.round(this.angle / STEP));
    if (this.#mode === "spring") {
      // Small fixed steps keep the spring stable however long the frame was.
      let left = Math.min(dt, 0.1);
      while (left > 0) {
        const h = Math.min(left, 1 / 240);
        const accel = -STIFFNESS * (this.angle - this.#target) - DAMPING * this.#velocity;
        this.#velocity += accel * h;
        this.angle += this.#velocity * h;
        left -= h;
      }
      if (Math.abs(this.angle - this.#target) < REST_ANGLE && Math.abs(this.#velocity) < REST_SPEED) {
        this.angle = this.#target;
        this.#rest();
      }
    }
    return this.moving;
  }

  #settle(face: number): void {
    this.#target = face * STEP;
    if (this.#reduced) {
      this.angle = this.#target;
      this.#rest();
      return;
    }
    this.#mode = "spring";
  }

  #rest(): void {
    this.#velocity = 0;
    this.#mode = "idle";
    const index = this.index;
    if (index !== this.#reported) {
      this.#reported = index;
      this.#choose(index);
    }
  }
}

/**
 * Whether a wheel event belongs to the reel: a gesture that began over it.
 * A desk scroll passing over the reel (the last wheel event was elsewhere,
 * under 300 ms ago) keeps scrolling the desk.
 */
export function wheelIsReels(lastWheelAt: number, lastWheelOnReel: boolean, now: number): boolean {
  return lastWheelOnReel || now - lastWheelAt >= 300;
}
