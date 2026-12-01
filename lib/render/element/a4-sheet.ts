/**
 * <a4-sheet>: one editable A4 page of context, rendered in 3D (WebGPU) or flat,
 * fully contained in a shadow root. Framework-free; the A4 workbench uses it
 * through components/A4Sheet.tsx, but any page can:
 *
 *   <script type="module">import { defineA4Sheet } from ".../a4-sheet.js"; defineA4Sheet();</script>
 *   <a4-sheet value="Purpose: …" lens="syntax" fold-bottom="0.4"></a4-sheet>
 *
 * Attributes and events are declared once in ./contract.ts (`ATTRIBUTES`,
 * `A4SheetEventMap`). Attributes set initial and requested values; `view`
 * and `pose` read what is shown, after any orbit or fold.
 * Properties/methods: value, selectionStart, selectionEnd, view, pose,
 *   render (active rendering), setSelectionRange(), focus(), fold(),
 *   setPlane(), removePlane(), planeNames, setMarks(), clearMarks(),
 *   setHighlights(), clearHighlights(), markBounds(), setFoci(), clearFoci(),
 *   stripBounds().
 * Events: input (composed, from the inner textarea), plus the contract's
 *   a4-focus, a4-render, a4-viewchange, a4-posechange, a4-mark, and a4-strip.
 *
 * The element composes four controllers, each told only what it needs:
 * - EditorSurface: the textarea (text, selection, focus, IME, undo);
 * - FlatView: the painted page for flat rendering;
 * - PaperView: the WebGPU paper, its lifecycle, and orbit and pick input;
 * - FlatFocusLayer: the line focus's strips in flat rendering (PaperView
 *   draws them in 3D);
 * - PrintLayer: the text the print stylesheet shows.
 * Its display state is a pure reducer over attributes, orbit, and poses
 * (state.ts).
 */

import { fitScale, layoutRows, PIXEL_RATIO_CAP, pixelRatio, type PageSpec } from "../../page/index.ts";
import { slotRegion } from "../focus/layout.ts";
import { fociForText, type LiftFocus, Lifts } from "../focus/lift.ts";
import {
  pageModel,
  withMarks,
  withPlane,
  withSlots,
  type PageModel,
  type PagePlane,
  type PaintMarks,
  type PaintSlot,
} from "../paint/model.ts";
import { markAt, markGeometry } from "../paint/rules.ts";
import { FOLD_DURATION, foldPoseAt } from "../paper/animation.ts";
import { FLAT, type Pose } from "../paper/deform.ts";
import { browserGpu, type GpuProvider } from "../paper/gpu.ts";
import {
  A4_EVENTS,
  A4_SHEET_TAG,
  a4Event,
  ATTRIBUTES,
  checkFoci,
  OBSERVED_ATTRIBUTES,
  type A4AttributeName,
  type A4Bounds,
  type A4Focus,
  type A4Highlight,
  type A4MarkDetail,
  type A4Marks,
  type A4Render,
  type A4SheetEventMap,
  type A4ViewChange,
} from "./contract.ts";
import { EditorSurface } from "./editor.ts";
import { toPaintMarks } from "./marks.ts";
import { FlatFocusLayer } from "./flat-focus.ts";
import { FlatView } from "./flat-view.ts";
import { type DeskColor, PaperView } from "./paper-view.ts";
import { PrintLayer } from "./print-layer.ts";
import { changes, INITIAL_STATE, isPoseAttribute, reduce, type SheetAction, type SheetState } from "./state.ts";
import type { ViewStrip } from "./strips.ts";
import { DEFAULT_FONT, SHEET_STYLE } from "./style.ts";

export type { A4Render, A4RenderRequest, A4SheetEventMap } from "./contract.ts";

declare global {
  interface HTMLElementTagNameMap {
    "a4-sheet": A4SheetElement;
  }
}

/**
 * Per-cell values for a model lens: one value in [0, 1] per cell of `text`'s
 * grid on the sheet's preset (row-major, `cols` wide, max(page rows, rows
 * used) tall).
 */
export interface A4Plane {
  text: string;
  values: Float32Array;
  label?: string;
}

interface StoredPlane {
  readonly text: string;
  readonly values: Float32Array;
  readonly label: string;
  readonly cols: number;
}

/** Cells in `text`'s grid on `spec`: the page's rows, or more when the text overflows. */
const NO_HIGHLIGHTS: readonly A4Highlight[] = [];

function cellCount(text: string, spec: PageSpec): number {
  return Math.max(spec.rows, layoutRows(text, spec.cols).length) * spec.cols;
}

const DESK_FALLBACK: readonly [number, number, number] = [0.91, 0.9, 0.87];

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Two boxes the same to within half a pixel (or both none). */
function sameBox(a: A4Bounds | null, b: A4Bounds | null): boolean {
  if (!a || !b) return a === b;
  const near = (x: number, y: number) => Math.abs(x - y) < 0.5;
  return near(a.left, b.left) && near(a.top, b.top) && near(a.width, b.width) && near(a.height, b.height);
}

/** `--a4-desk`: a #rrggbb color, or `transparent` to show the page behind the 3D canvas. */
function deskColor(value: string): DeskColor {
  if (value.trim() === "transparent") return "transparent";
  const m = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!m?.[1]) return DESK_FALLBACK;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

type Listener<E> = (this: A4SheetElement, event: E) => unknown;

export class A4SheetElement extends HTMLElement {
  static observedAttributes = OBSERVED_ATTRIBUTES;
  /**
   * Where 3D rendering gets its GPU device: the browser's WebGPU, shared by
   * every sheet. Set it before a sheet is created to supply another.
   */
  static gpu: GpuProvider = browserGpu();

  readonly #root: ShadowRoot;
  readonly #stage: HTMLDivElement;
  readonly #editor: EditorSurface;
  readonly #flat: FlatView;
  readonly #paper: PaperView;
  readonly #flatFocus: FlatFocusLayer;
  readonly #print: PrintLayer;

  #state: SheetState = INITIAL_STATE;
  readonly #planes = new Map<string, StoredPlane>();
  #model: PageModel | null = null;
  #reported: A4Render | null = null;
  #frame = 0;
  #animation = 0;
  #fontFamily = DEFAULT_FONT;
  #fontsRequested = false;
  #resize: ResizeObserver | null = null;
  #desk: { readonly css: string; readonly color: DeskColor } | null = null;
  #explainedFlat = false;
  /** Row marks and the text they describe (setMarks). */
  #marks: { readonly text: string; readonly marks: PaintMarks } | null = null;
  /** Highlighted spans and the text they describe (setHighlights). */
  #highlights: { readonly text: string; readonly ranges: readonly A4Highlight[] } | null = null;
  /** The mark under the pointer, as "row:<n>", "page", or "" for none. */
  #markTarget = "";
  /** The foci and the text they describe (setFoci), how far each has risen, and the last given to the lifts. */
  #foci: { readonly text: string; readonly foci: readonly LiftFocus[] } | null = null;
  readonly #lifts = new Lifts(reducedMotion);
  #lifted: readonly LiftFocus[] = [];
  #liftFrame = 0;
  /** The focus slots on the page, kept while they don't change so the page isn't repainted. */
  #slots: { readonly key: string; readonly slots: readonly PaintSlot[] } = { key: "", slots: [] };
  /** The primary strip's box, as last reported by a4-strip. */
  #stripBox: A4Bounds | null = null;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: "open", delegatesFocus: true });
    const style = document.createElement("style");
    style.textContent = SHEET_STYLE;
    this.#stage = document.createElement("div");
    this.#stage.className = "stage";

    this.#editor = new EditorSurface(this.#root, {
      input: () => this.#schedule(),
      selection: () => this.#schedule(),
      focus: () => this.dispatchEvent(a4Event(A4_EVENTS.focus, null)),
    });
    this.#flat = new FlatView(this.#editor.element);
    const { gpu } = this.constructor as typeof A4SheetElement;
    this.#paper = new PaperView(gpu, {
      status: () => this.#applyRender(),
      select: (start, end, direction) => {
        this.#editor.focus();
        this.#editor.select(start, end, direction);
      },
      orbit: (view) => {
        this.#dispatch({ type: "orbit", view });
        this.dispatchEvent(a4Event(A4_EVENTS.viewChange, view));
      },
    });
    this.#flatFocus = new FlatFocusLayer((offset) => {
      this.#editor.focus();
      this.#editor.select(offset, offset, "none");
    });
    this.#print = new PrintLayer();

    for (const node of [this.#paper.canvas, this.#flat.element, this.#flatFocus.element, this.#print.element]) {
      this.#stage.appendChild(node);
    }
    this.#stage.addEventListener("pointermove", (e) => this.#hoverMarks(e));
    this.#stage.addEventListener("pointerleave", () => this.#emitMark("", null));
    this.#root.appendChild(style);
    this.#root.appendChild(this.#stage);
  }

  // -------------------------------------------------------------------------
  // Lifecycle

  connectedCallback() {
    // A property set before upgrade shadows the accessor; re-apply it.
    if (Object.hasOwn(this, "value")) {
      const v: unknown = Reflect.get(this, "value");
      Reflect.deleteProperty(this, "value");
      this.value = String(v ?? "");
    }
    this.#editor.seed(this.getAttribute("value") ?? "");
    this.#resize = new ResizeObserver(() => this.#schedule());
    this.#resize.observe(this);
    this.#editor.connect();
    this.#print.connect();
    this.#loadFonts();
    this.#applyRender();
  }

  disconnectedCallback() {
    this.#resize?.disconnect();
    this.#resize = null;
    this.#editor.disconnect();
    this.#print.disconnect();
    if (this.#frame) cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#stopAnimation();
    if (this.#liftFrame) cancelAnimationFrame(this.#liftFrame);
    this.#liftFrame = 0;
    this.#paper.stop();
  }

  /** Every set applies, even when it equals the previous attribute value (after an orbit, say). */
  attributeChangedCallback(name: A4AttributeName, _old: string | null, value: string | null) {
    if (name === "value") {
      this.#editor.seed(ATTRIBUTES.value.parse(value));
      this.#schedule();
      return;
    }
    if (isPoseAttribute(name)) this.#stopAnimation();
    this.#dispatch({ type: "attribute", name, value });
  }

  #dispatch(action: SheetAction) {
    const prev = this.#state;
    this.#state = reduce(prev, action);
    const changed = changes(prev, this.#state);
    if (changed.label) this.#editor.setLabel(this.#state.label);
    if (changed.readOnly) this.#editor.setReadOnly(this.#state.readOnly);
    if (changed.render) this.#applyRender();
    this.#schedule();
  }

  // -------------------------------------------------------------------------
  // Typed events (A4SheetEventMap), alongside the standard ones.

  override addEventListener<K extends keyof A4SheetEventMap>(
    type: K,
    listener: Listener<A4SheetEventMap[K]>,
    options?: boolean | AddEventListenerOptions,
  ): void;
  override addEventListener<K extends keyof HTMLElementEventMap>(
    type: K,
    listener: Listener<HTMLElementEventMap[K]>,
    options?: boolean | AddEventListenerOptions,
  ): void;
  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void {
    super.addEventListener(type, listener, options);
  }

  override removeEventListener<K extends keyof A4SheetEventMap>(
    type: K,
    listener: Listener<A4SheetEventMap[K]>,
    options?: boolean | EventListenerOptions,
  ): void;
  override removeEventListener<K extends keyof HTMLElementEventMap>(
    type: K,
    listener: Listener<HTMLElementEventMap[K]>,
    options?: boolean | EventListenerOptions,
  ): void;
  override removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
  override removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void {
    super.removeEventListener(type, listener, options);
  }

  // -------------------------------------------------------------------------
  // Public API

  get value(): string {
    return this.#editor.value;
  }

  /** Whether editing is off (the `readonly` attribute). Selecting and copying still work. */
  get readOnly(): boolean {
    return this.#state.readOnly;
  }

  set readOnly(readOnly: boolean) {
    this.toggleAttribute("readonly", Boolean(readOnly));
  }

  set value(text: string) {
    this.#editor.value = String(text ?? "");
    this.#schedule();
  }

  get selectionStart(): number {
    return this.#editor.element.selectionStart;
  }

  get selectionEnd(): number {
    return this.#editor.element.selectionEnd;
  }

  /** The rendering in use: "3d", "flat", or null while undecided. */
  get render(): A4Render | null {
    return this.#reported;
  }

  /** The camera shown now, including after the user orbits it. */
  get view(): A4ViewChange {
    return { tilt: this.#state.view.tilt, turn: this.#state.view.turn };
  }

  /** The paper's pose shown now, including during and after `fold()`. */
  get pose(): Pose {
    return { ...this.#state.pose };
  }

  /**
   * Set a named plane of per-cell values for a model lens. Throws RangeError
   * when the value count doesn't match the plane text's grid.
   */
  setPlane(name: string, plane: A4Plane) {
    if (!name) throw new RangeError("A plane needs a name.");
    const { spec } = this.#state;
    const expected = cellCount(plane.text, spec);
    if (!(plane.values instanceof Float32Array) || plane.values.length !== expected) {
      throw new RangeError(
        `Plane "${name}" has ${plane.values?.length ?? 0} values; its text's grid has ${expected} cells.`,
      );
    }
    this.#planes.set(name, { text: plane.text, values: plane.values, label: plane.label ?? name, cols: spec.cols });
    this.#schedule();
  }

  removePlane(name: string) {
    if (this.#planes.delete(name)) this.#schedule();
  }

  /** Names of the planes set on this sheet. */
  get planeNames(): string[] {
    return [...this.#planes.keys()];
  }

  /**
   * Set the margin's row marks for `marks.text`: one per row of that text's
   * grid. They're drawn while the sheet holds that text; otherwise the gray
   * gauge is. Throws RangeError for the wrong number of rows.
   */
  setMarks(marks: A4Marks) {
    this.#marks = { text: marks.text, marks: toPaintMarks(marks, this.#state.spec) };
    this.#schedule();
  }

  clearMarks() {
    if (!this.#marks) return;
    this.#marks = null;
    this.#schedule();
  }

  /** Highlight spans of `text` (character offsets), under the glyphs and in any lens, while the sheet holds it. */
  setHighlights(text: string, ranges: readonly A4Highlight[]) {
    this.#highlights = { text, ranges: ranges.map((r) => ({ start: r.start, end: r.end })) };
    this.#schedule();
  }

  clearHighlights() {
    if (!this.#highlights) return;
    this.#highlights = null;
    this.#schedule();
  }

  /**
   * Row `row`'s mark, or the page mark with "page", in client coordinates:
   * exact in flat rendering; in 3D, the sheet's right edge at the row's
   * height on the paper, which is close enough to place a card beside it.
   */
  markBounds(row: number | "page"): A4Bounds | null {
    const { spec } = this.#state;
    const g = markGeometry(spec);
    const y = row === "page" ? g.pageY - spec.cellH / 2 : spec.marginY + row * spec.cellH;
    if (this.#effectiveRender() === "flat") return this.#flat.clientBox(g.x, y, g.right - g.x, spec.cellH);
    const rect = this.getBoundingClientRect();
    const top = rect.top + (y / spec.paperH) * rect.height;
    return { left: rect.right - 48, top, width: 40, height: Math.max(12, (spec.cellH / spec.paperH) * rect.height) };
  }

  /**
   * Lift runs of `text`'s rows into focus (line-focus spec), while the sheet
   * holds that text: at most one primary and MAX_FOCI in all. Throws a
   * RangeError for a run outside the text's grid, or too many.
   */
  setFoci(text: string, foci: readonly A4Focus[]) {
    const { spec } = this.#state;
    checkFoci(foci, Math.max(spec.rows, layoutRows(text, spec.cols).length));
    this.#foci = { text, foci: foci.map((f) => ({ rows: [f.rows[0], f.rows[1]], emphasis: f.emphasis })) };
    this.#schedule();
  }

  clearFoci() {
    if (!this.#foci) return;
    this.#foci = null;
    this.#schedule();
  }

  /** The primary strip's box in client coordinates once it has settled, or null. */
  stripBounds(): A4Bounds | null {
    return this.#stripBox;
  }

  setSelectionRange(start: number, end: number, direction?: "forward" | "backward" | "none") {
    this.#editor.select(start, end, direction);
  }

  override focus(options?: FocusOptions) {
    this.#editor.focus(options);
  }

  /** Play the letter-fold animation (or toggle the pose with reduced motion). */
  fold() {
    this.#stopAnimation();
    if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const { pose } = this.#state;
      const folded = pose.foldBottom === 1 && pose.foldTop === 1;
      this.#dispatch({ type: "pose", pose: folded ? FLAT : { foldBottom: 1, foldTop: 1, curl: 0 } });
      this.#emitPose();
      return;
    }
    const started = performance.now();
    const step = (now: number) => {
      const t = (now - started) / 1000;
      // A fold frame changes only the pose: the renderer re-deforms the paper, and nothing repaints.
      this.#state = reduce(this.#state, { type: "pose", pose: foldPoseAt(t) });
      this.#paint();
      if (t >= FOLD_DURATION) {
        this.#animation = 0;
        this.#emitPose();
        return;
      }
      this.#animation = requestAnimationFrame(step);
    };
    this.#animation = requestAnimationFrame(step);
  }

  // -------------------------------------------------------------------------
  // Internals

  #stopAnimation() {
    if (this.#animation) cancelAnimationFrame(this.#animation);
    this.#animation = 0;
  }

  #emitPose() {
    this.dispatchEvent(a4Event(A4_EVENTS.poseChange, this.pose));
  }

  #effectiveRender(): A4Render {
    if (this.#state.request === "flat" || this.#paper.state.kind === "unavailable") return "flat";
    return "3d";
  }

  #applyRender() {
    if (!this.isConnected) return;
    const render = this.#effectiveRender();
    this.#stage.dataset.render = render;
    if (render === "3d") this.#paper.start();
    const status = this.#paper.state;
    if (status.kind === "unavailable" && this.#state.request !== "flat" && !this.#explainedFlat) {
      this.#explainedFlat = true;
      console.info(`<a4-sheet> renders flat: ${status.reason}`);
    }
    // Report only settled renderings: 3D once the renderer exists, or flat.
    const settled: A4Render | null = render === "flat" || status.kind === "ready" ? render : null;
    if (settled && settled !== this.#reported) {
      this.#reported = settled;
      this.dispatchEvent(a4Event(A4_EVENTS.render, settled));
    }
    this.#schedule();
  }

  #loadFonts() {
    const family = getComputedStyle(this).getPropertyValue("--a4-font").trim();
    if (family) this.#fontFamily = family;
    if (this.#fontsRequested || typeof document.fonts === "undefined") return;
    this.#fontsRequested = true;
    Promise.all([
      document.fonts.load(`400 16px ${this.#fontFamily}`),
      document.fonts.load(`600 16px ${this.#fontFamily}`),
    ])
      .catch(() => {})
      .finally(() => {
        // Glyphs painted before the font arrived used a fallback: paint them again.
        this.#flat.invalidate();
        this.#paper.invalidate();
        this.#flatFocus.invalidate();
        this.#schedule();
      });
  }

  /** The active model lens's values, if they still describe this exact text on this preset. */
  #plane(text: string): PagePlane | undefined {
    const { plane: name, spec } = this.#state;
    const plane = name ? this.#planes.get(name) : undefined;
    if (!plane || plane.text !== text || plane.cols !== spec.cols) return undefined;
    if (plane.values.length !== cellCount(text, spec)) return undefined;
    return { values: plane.values, cols: plane.cols };
  }

  /** The page as the painter sees it, rebuilt only when the text, preset, lens, lens row, or plane changed. */
  #getModel(): PageModel {
    const text = this.#editor.value;
    const { spec, lens, lensRow } = this.#state;
    const m = this.#model;
    const same = m && m.text === text && m.spec === spec && m.lens === lens && m.lensRow === lensRow;
    const base = same ? m : pageModel(text, spec, lens, undefined, lensRow);
    const plane = this.#plane(text);
    const planed = base.plane?.values === plane?.values ? base : withPlane(base, plane);
    const marks = this.#marks?.text === text ? this.#marks.marks : undefined;
    const highlights = this.#highlights?.text === text ? this.#highlights.ranges : NO_HIGHLIGHTS;
    this.#model = withMarks(planed, marks, this.#state.marks, highlights);
    return this.#model;
  }

  /** The paper point (mm) under the pointer in the rendering shown, or null. */
  #pageAt(clientX: number, clientY: number): { readonly x: number; readonly y: number } | null {
    if (this.#effectiveRender() === "flat") return this.#flat.pageAt(clientX, clientY);
    if (this.#paper.dragging) return null;
    return this.#paper.pageAt(clientX, clientY);
  }

  /** Dispatch `a4-mark` when the pointer moves onto, between, or off the marks. */
  #hoverMarks(e: PointerEvent) {
    const point = this.#pageAt(e.clientX, e.clientY);
    const model = this.#model;
    const hit = point && model ? markAt(point.x, point.y, this.#state.spec, model.rows.length) : null;
    const row = hit?.target === "row" && this.#state.marks !== "hidden" ? hit.row : null;
    let target = "";
    if (hit?.target === "page") target = "page";
    else if (row !== null) target = `row:${row}`;
    if (target === this.#markTarget) return;
    let bounds: A4Bounds | null = null;
    if (target) {
      bounds =
        this.#effectiveRender() === "flat"
          ? this.markBounds(row ?? "page")
          : { left: e.clientX - 6, top: e.clientY - 8, width: 12, height: 16 };
    }
    this.#emitMark(target, bounds);
  }

  #emitMark(target: string, bounds: A4Bounds | null) {
    if (target === this.#markTarget) return;
    this.#markTarget = target;
    let detail: A4MarkDetail = { target: null, row: null, bounds: null };
    if (target.startsWith("row:")) detail = { target: "row", row: Number(target.slice(4)), bounds };
    else if (target === "page") detail = { target: "page", row: null, bounds };
    this.dispatchEvent(a4Event(A4_EVENTS.mark, detail));
  }

  /** The desk behind the 3D paper (`--a4-desk`), parsed once per value. */
  #deskColor(): DeskColor {
    const css = getComputedStyle(this).getPropertyValue("--a4-desk");
    if (this.#desk?.css !== css) this.#desk = { css, color: deskColor(css) };
    return this.#desk.color;
  }

  #schedule() {
    if (this.#frame || !this.isConnected) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.#paint();
    });
  }

  /** Flat sheet scale in CSS px per mm. */
  #flatScale(): number {
    const { paperW: w, paperH: h } = this.#state.spec;
    return this.#state.zoom ?? fitScale({ width: this.clientWidth }, { paper: { w, h } });
  }

  #paint() {
    if (!this.isConnected) return;
    const base = this.#getModel();
    this.#liftFoci(base.text);
    const strips = this.#strips(base);
    const model = withSlots(base, this.#slotsFor(strips));
    this.#model = model;
    const state = this.#state;
    const scale = this.#flatScale();
    this.#editor.layout(state.spec, scale, model.rows.length);
    this.#print.update(model);
    const selection = this.#editor.selection;
    let primary: A4Bounds | null;
    if (this.#effectiveRender() === "flat") {
      const dpr = pixelRatio(window.devicePixelRatio, PIXEL_RATIO_CAP.flat);
      this.#flat.draw(model, { scale, pxPerMm: scale * dpr, fontFamily: this.#fontFamily, grid: state.grid });
      primary = this.#flatFocus.draw({
        model,
        strips,
        clientBox: (x, y, w, h) => this.#flat.clientBox(x, y, w, h),
        selection,
        fontFamily: this.#fontFamily,
        grid: state.grid,
        light: state.view.light,
      });
    } else {
      primary = this.#paper.draw({
        model,
        state,
        selection,
        fontFamily: this.#fontFamily,
        desk: this.#deskColor(),
        strips,
      });
    }
    this.#reportStrip(this.#lifts.settledPrimary ? primary : null);
  }

  /** Hand the lifts the foci for `text` when they changed, and keep frames coming while any moves. */
  #liftFoci(text: string) {
    const wanted = fociForText(this.#foci, text);
    if (wanted !== this.#lifted) {
      this.#lifted = wanted;
      this.#lifts.set(wanted);
    }
    if (this.#lifts.moving && !this.#liftFrame) {
      let last = performance.now();
      const step = (now: number) => {
        // A rise or a sink changes only the strips and the slots: nothing else repaints.
        const moving = this.#lifts.tick(Math.max(0, now - last) / 1000);
        last = now;
        this.#liftFrame = moving ? requestAnimationFrame(step) : 0;
        this.#paint();
      };
      this.#liftFrame = requestAnimationFrame(step);
    }
  }

  /** The strips to draw: each lifted run's slot (as wide as its rows' text, and the caret on them), and how far it has risen. */
  #strips(model: PageModel): ViewStrip[] {
    const { start } = this.#editor.selection;
    return this.#lifts.runs.map((run) => {
      const [first, last] = run.rows;
      let used = 0;
      let caretCol: number | null = null;
      for (let r = first; r <= last; r++) {
        const row = model.rows[r];
        if (!row) continue;
        used = Math.max(used, row.end - row.start);
        if (start >= row.start && start <= row.end) caretCol = start - row.start;
      }
      return {
        key: run.key,
        region: slotRegion(model.spec, run.rows, used, caretCol),
        emphasis: run.emphasis,
        t: run.lift.value,
        leaving: run.lift.target === 0,
      };
    });
  }

  /** The slots the strips leave on the page, the same array while they don't change. */
  #slotsFor(strips: readonly ViewStrip[]): readonly PaintSlot[] {
    const key = strips.map(({ region: r }) => `${r.x},${r.y},${r.w},${r.h}`).join(";");
    if (key !== this.#slots.key) {
      this.#slots = { key, slots: strips.map(({ region: r }) => ({ x: r.x, y: r.y, w: r.w, h: r.h })) };
    }
    return this.#slots.slots;
  }

  /** Dispatch a4-strip when the settled primary strip's box changed, or it went. */
  #reportStrip(box: A4Bounds | null) {
    if (sameBox(box, this.#stripBox)) return;
    this.#stripBox = box;
    this.dispatchEvent(a4Event(A4_EVENTS.strip, box));
  }
}

/** Whether `A4SheetElement` itself is registered (under any name). */
function baseRegistered(): boolean {
  const registry = customElements as CustomElementRegistry & {
    getName?(ctor: CustomElementConstructor): string | null;
  };
  return baseDefined || (registry.getName?.(A4SheetElement) ?? null) !== null;
}
let baseDefined = false;

/**
 * Register the sheet as <a4-sheet>, or under another name. Safe to call more
 * than once, and with several names: a constructor can be registered only
 * once, so each name after the first gets its own subclass.
 */
export function defineA4Sheet(name: string = A4_SHEET_TAG): void {
  if (typeof customElements === "undefined" || customElements.get(name)) return;
  if (!baseRegistered()) {
    customElements.define(name, A4SheetElement);
    baseDefined = true;
    return;
  }
  customElements.define(name, class extends A4SheetElement {});
}
