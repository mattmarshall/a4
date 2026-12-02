"use client";

/**
 * The line focus's lens (line-focus spec): one band across the desk, centered
 * in it, that the focused line and its neighbors scroll through, with the
 * row's readout in a rail under them.
 *
 * It owns every spring of the focus: how far the lens is up (E), where the
 * text has scrolled to (P, in rows), and the cross-fade when the focus moves
 * to the other sheet (S). Each frame while one moves, it moves its five row
 * canvases with the compositor (offset, blur, and fade by distance from the
 * center), shades every sheet around the focused row (`spotlight`), and
 * shades the desk. The canvases are painted with the sheet's own painter
 * (`paintRows`) only when their row changes, the lens is resized, or a sheet
 * says its rows changed (`a4-paint`). Nothing runs at rest.
 */

import { type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject, useEffect, useRef } from "react";
import type { PageSpec, VisualRow } from "@/lib/page";
import { type A4Marks, SpringValue } from "@/lib/render";
import type { Slot } from "@/lib/workspace";
import type { A4SheetHandle } from "../A4Sheet";
import { hasText, type RowTarget, WHEEL, type WheelRows, type WheelState, wheelSettle, wheelStep } from "./line-focus";
import styles from "./FocusLens.module.css";

export interface FocusLensProps {
  /** The line in focus, or null. */
  readonly focus: RowTarget | null;
  /** The sheets on the desk. */
  readonly shown: readonly Slot[];
  readonly texts: Readonly<Record<Slot, string>>;
  readonly rows: Readonly<Record<Slot, readonly VisualRow[]>>;
  readonly specs: Readonly<Record<Slot, PageSpec>>;
  readonly marks: Readonly<Record<Slot, A4Marks | null>>;
  readonly handles: Readonly<Record<Slot, RefObject<A4SheetHandle | null>>>;
  /** The focused row's readout, for the rail. */
  readonly rail: ReactNode;
  /** Scrolling moved the row nearest the lens's center to `row`, or settled there. */
  readonly onScroll: (row: number) => void;
  /** A press on a line in the lens, at a column. */
  readonly onPress: (row: number, col: number) => void;
  readonly onEnter: () => void;
  readonly onLeave: () => void;
}

/** Rows above and below the center that the lens keeps painted. */
const REACH = 2;
const LINES = 2 * REACH + 1;
/** Each row's blur (px) and fade per row from the center. */
const BLUR = 2.6;
const FADE = 0.32;
/** Spring responses (s): the lens rising and sinking, the text scrolling (and while the wheel drives it), and the cross-fade. */
const RESPONSE = { rise: 0.22, sink: 0.16, scroll: 0.15, wheel: 0.08, swap: 0.16 } as const;
const REST = { distance: 0.01, speed: 0.5 } as const;
/** The lens's margin from the desk's sides, CSS px, and the row pitch in cell heights. */
const SIDE = 16;
const PITCH = 1.5;

interface Line {
  slot: Slot | null;
  row: number;
  dirty: boolean;
}

interface Geometry {
  readonly slot: Slot;
  /** Cell width and height, row pitch, the rows' band, and the lens's top, CSS px. */
  readonly cw: number;
  readonly ch: number;
  readonly pitch: number;
  readonly lines: number;
  readonly top: number;
}

/** A row's parts: its number, its glyphs' canvas, and its mark's bar. */
function partsOf(row: HTMLElement) {
  return {
    number: row.querySelector<HTMLElement>(`.${styles.number}`),
    canvas: row.querySelector("canvas"),
    mark: row.querySelector<HTMLElement>(`.${styles.mark}`),
    bar: row.querySelector<HTMLElement>(`.${styles.bar}`),
  };
}

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function FocusLens(props: FocusLensProps) {
  const root = useRef<HTMLElement | null>(null);
  const track = useRef<HTMLDivElement | null>(null);
  const rail = useRef<HTMLDivElement | null>(null);
  const rowEls = useRef<(HTMLDivElement | null)[]>([]);
  const latest = useRef(props);
  latest.current = props;

  // The lens's motion and state, kept out of React: it changes every frame while anything moves.
  const m = useRef<{
    e: SpringValue;
    p: SpringValue;
    s: SpringValue;
    slot: Slot | null;
    wheel: WheelState | null;
    /** The row last reported through onScroll. */
    reported: number | null;
    lines: Line[];
    geometry: Geometry | null;
    measure: boolean;
    frame: number;
    last: number;
    /** Whether the sheets are shaded, so leaving clears them once. */
    lit: boolean;
  } | null>(null);
  if (!m.current) {
    const reduced = reducedMotion();
    m.current = {
      e: new SpringValue(0, { reducedMotion: reduced, response: RESPONSE.rise, rest: REST }),
      p: new SpringValue(0, { reducedMotion: reduced, response: RESPONSE.scroll, rest: REST }),
      s: new SpringValue(1, { reducedMotion: reduced, response: RESPONSE.swap, rest: REST }),
      slot: null,
      wheel: null,
      reported: null,
      lines: Array.from({ length: LINES }, () => ({ slot: null, row: -1, dirty: true })),
      geometry: null,
      measure: true,
      frame: 0,
      last: 0,
      lit: false,
    };
  }

  const start = useRef<() => void>(() => {});

  // The frame loop: runs only while something moves, or once to repaint.
  useEffect(() => {
    const state = m.current;
    if (!state) return;

    const measure = (slot: Slot): Geometry | null => {
      const el = root.current;
      const frame = el?.parentElement;
      if (!el || !frame) return null;
      const spec = latest.current.specs[slot];
      const width = frame.clientWidth - 2 * SIDE;
      const cw = width / (spec.cols + 8);
      const ch = (cw * spec.cellH) / spec.cellW;
      const pitch = PITCH * ch;
      const lines = 3 * pitch;
      const railH = rail.current?.offsetHeight ?? 0;
      const top = Math.max(8, (frame.clientHeight - lines - railH) / 2);
      if (track.current) track.current.style.height = `${lines}px`;
      for (const row of rowEls.current) {
        if (!row) continue;
        row.style.height = `${pitch}px`;
        const { number, canvas, mark } = partsOf(row);
        if (!number || !canvas || !mark) continue;
        number.style.width = `${3 * cw}px`;
        number.style.paddingRight = `${cw}px`;
        number.style.fontSize = `${Math.max(9, 0.55 * ch)}px`;
        canvas.style.width = `${spec.cols * cw}px`;
        canvas.style.height = `${ch}px`;
        mark.style.width = `${4 * cw}px`;
      }
      for (const line of state.lines) line.dirty = true;
      return { slot, cw, ch, pitch, lines, top };
    };

    /** Paint line `i` for row `row` of the focused sheet: its glyphs, its number, and its mark. */
    const paint = (i: number, slot: Slot, row: number, g: Geometry) => {
      const el = rowEls.current[i];
      const line = state.lines[i];
      if (!el || !line) return;
      const { rows, specs, handles, marks } = latest.current;
      const { number, canvas, bar } = partsOf(el);
      if (!number || !canvas) return;
      const spec = specs[slot];
      const grid = Math.max(spec.rows, rows[slot].length);
      const inGrid = row >= 0 && row < grid;
      const painted = inGrid && handles[slot].current?.paintRows(canvas, row, row, g.ch);
      canvas.style.visibility = painted ? "visible" : "hidden";
      number.textContent = inGrid ? String(row + 1) : "";
      const ink = rows[slot][row]?.ink ?? 0;
      if (bar) {
        bar.style.width = ink > 0 ? `${Math.max(2, (Math.min(ink, spec.cols) / spec.cols) * 3 * g.cw)}px` : "0";
        bar.style.background = marks[slot]?.rows[row]?.color ?? "var(--a4-page-gauge)";
      }
      line.slot = slot;
      line.row = row;
      line.dirty = false;
    };

    const step = (now: number) => {
      state.frame = 0;
      const dt = state.last ? Math.min(0.05, (now - state.last) / 1000) : 1 / 60;
      state.last = now;
      const { focus, shown, texts, rows, specs, handles } = latest.current;

      // A scroll that has stopped settles on a row with text.
      if (state.wheel && state.slot && now - state.wheel.at >= WHEEL.settle) {
        const slot = state.slot;
        const at = state.reported ?? Math.round(state.p.value);
        const ctx: WheelRows = {
          row: at,
          count: rows[slot].length,
          text: (r) => hasText(rows[slot], r),
          pitch: state.geometry?.pitch ?? 1,
        };
        const settled = wheelSettle(state.wheel, ctx);
        state.wheel = null;
        state.p.setResponse(RESPONSE.scroll);
        state.p.set(settled);
        if (settled !== state.reported) {
          state.reported = settled;
          latest.current.onScroll(settled);
        }
      }

      let moving = state.e.tick(dt);
      moving = state.p.tick(dt) || moving;
      moving = state.s.tick(dt) || moving;
      const e = Math.min(1, Math.max(0, state.e.value));
      const el = root.current;
      const slot = state.slot;

      if (slot && (state.measure || state.geometry?.slot !== slot)) {
        state.geometry = measure(slot);
        state.measure = false;
      }
      const g = state.geometry;

      if (el) {
        el.style.visibility = e > 0 ? "visible" : "hidden";
        el.style.opacity = e.toFixed(3);
        el.style.transform = `translateY(${((g?.top ?? 0) + (1 - e) * 8).toFixed(2)}px) scale(${(0.985 + 0.015 * e).toFixed(4)})`;
        el.style.filter = e > 0.995 ? "" : `blur(${((1 - e) * 5).toFixed(2)}px)`;
        el.style.pointerEvents = focus && e > 0.5 ? "auto" : "none";
        el.parentElement?.style.setProperty("--a4-focus-amount", e.toFixed(3));
      }

      // The shade: every sheet at the lens's amount, lit only around the focused row.
      if (e > 0 && slot) {
        for (const s of shown) {
          const grid = Math.max(specs[s].rows, rows[s].length);
          const row = s === slot ? Math.min(grid - 1, Math.max(0, state.p.value)) : null;
          handles[s].current?.spotlight(texts[s], { row, amount: e });
        }
        state.lit = true;
      } else if (state.lit) {
        for (const s of shown) handles[s].current?.spotlight(texts[s], null);
        state.lit = false;
      }

      // The rows: five around the scroll position, each moved, blurred, and faded by its distance from the center.
      if (slot && g && e > 0) {
        if (track.current) track.current.style.opacity = Math.min(1, state.s.value).toFixed(3);
        const base = Math.round(state.p.value);
        for (let i = 0; i < LINES; i++) {
          const row = base + i - REACH;
          const line = state.lines[i];
          const rowEl = rowEls.current[i];
          if (!line || !rowEl) continue;
          if (line.dirty || line.row !== row || line.slot !== slot) paint(i, slot, row, g);
          const d = row - state.p.value;
          const ad = Math.abs(d);
          rowEl.style.transform = `translateY(${(g.lines / 2 + d * g.pitch - g.pitch / 2).toFixed(2)}px)`;
          rowEl.style.filter = ad < 0.02 ? "" : `blur(${(ad * BLUR).toFixed(2)}px)`;
          rowEl.style.opacity = Math.max(0, 1 - ad * FADE).toFixed(3);
        }
      }

      if (e === 0 && !focus) {
        state.slot = null;
        state.reported = null;
      }
      if (moving || state.wheel) state.frame = requestAnimationFrame(step);
      else state.last = 0;
    };

    start.current = () => {
      if (!state.frame) state.frame = requestAnimationFrame(step);
    };

    // A sheet's rows changed (text, lens, highlights, the caret): repaint the lens's rows.
    const frame = root.current?.parentElement;
    const repaint = () => {
      for (const line of state.lines) line.dirty = true;
      if (state.slot) start.current();
    };
    const resize = new ResizeObserver(() => {
      state.measure = true;
      if (state.slot) start.current();
    });
    if (frame) {
      frame.addEventListener("a4-paint", repaint);
      resize.observe(frame);
    }

    // Scrolling over the lens moves the text through it.
    const el = root.current;
    const wheel = (ev: WheelEvent) => {
      const { focus, rows } = latest.current;
      const slot = state.slot;
      if (!focus || !slot || state.e.target === 0) return;
      const ctx: WheelRows = {
        row: state.reported ?? focus.row,
        count: rows[slot].length,
        text: (r) => hasText(rows[slot], r),
        pitch: state.geometry?.pitch ?? 1,
      };
      const result = wheelStep(state.wheel, ev, ctx, state.p.value, performance.now());
      if (!result || result.kind === "pass") return;
      ev.preventDefault();
      if (result.kind === "step") {
        state.wheel = null;
        state.p.setResponse(RESPONSE.scroll);
        state.p.set(result.row);
      } else {
        state.wheel = result.state;
        state.p.setResponse(RESPONSE.wheel);
        state.p.set(result.state.position);
      }
      // Only a row with text can be in focus: passing a blank row, the focus stays where it was.
      if (result.row !== state.reported && hasText(rows[slot], result.row)) {
        state.reported = result.row;
        latest.current.onScroll(result.row);
      }
      start.current();
    };
    el?.addEventListener("wheel", wheel, { passive: false });

    return () => {
      if (state.frame) cancelAnimationFrame(state.frame);
      state.frame = 0;
      frame?.removeEventListener("a4-paint", repaint);
      resize.disconnect();
      el?.removeEventListener("wheel", wheel);
    };
  }, []);

  // The focus came, moved, or went.
  const { focus } = props;
  const focusSlot = focus?.slot ?? null;
  const focusRow = focus?.row ?? null;
  useEffect(() => {
    const state = m.current;
    if (!state) return;
    if (focusSlot === null || focusRow === null) {
      state.wheel = null;
      state.e.setResponse(RESPONSE.sink);
      state.e.set(0);
      start.current();
      return;
    }
    const fresh = state.slot === null || state.e.value < 0.05;
    if (fresh) {
      state.slot = focusSlot;
      state.p.jump(focusRow);
      state.s.jump(1);
      state.measure = true;
    } else if (state.slot !== focusSlot) {
      // To the other sheet: the text cross-fades instead of scrolling.
      state.slot = focusSlot;
      state.wheel = null;
      state.p.jump(focusRow);
      state.s.jump(0.2);
      state.s.set(1);
      state.measure = true;
    } else if (!state.wheel || focusRow !== state.reported) {
      // Moved by the pointer or the keys (a scroll moves the text itself).
      state.wheel = null;
      state.p.setResponse(RESPONSE.scroll);
      state.p.set(focusRow);
    }
    state.reported = focusRow;
    state.e.setResponse(RESPONSE.rise);
    state.e.set(1);
    start.current();
  }, [focusSlot, focusRow]);

  // The rail's content changed: its height may have too.
  const { rail: railContent } = props;
  useEffect(() => {
    const state = m.current;
    if (!state || railContent === null) return;
    state.measure = true;
    start.current();
  }, [railContent]);

  /** A press on a line: its row, and the column under the pointer. */
  const pressed = (ev: ReactPointerEvent) => {
    const state = m.current;
    const g = state?.geometry;
    if (!state || !g || ev.button !== 0) return;
    const i = rowEls.current.findIndex((el) => el?.contains(ev.target as Node));
    const line = state.lines[i];
    const el = rowEls.current[i];
    if (!line || !el || line.row < 0) return;
    const left = partsOf(el).canvas?.getBoundingClientRect().left ?? 0;
    const spec = latest.current.specs[g.slot];
    const col = Math.min(spec.cols, Math.max(0, Math.floor((ev.clientX - left) / g.cw)));
    ev.preventDefault();
    latest.current.onPress(line.row, col);
  };

  return (
    <section
      className={styles.lens}
      ref={root}
      aria-label="Line in focus"
      data-print="hide"
      onPointerEnter={() => latest.current.onEnter()}
      onPointerLeave={() => latest.current.onLeave()}
    >
      <div className={styles.track} ref={track} aria-hidden="true" onPointerDown={pressed}>
        {Array.from({ length: LINES }, (_, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: the five rows are fixed slots that change rows as the text scrolls.
            key={i}
            className={styles.row}
            ref={(el) => {
              rowEls.current[i] = el;
            }}
          >
            <span className={styles.number} />
            <canvas className={styles.glyphs} />
            <span className={styles.mark}>
              <i className={styles.bar} />
            </span>
          </div>
        ))}
      </div>
      <div className={styles.rail} ref={rail}>
        {props.rail}
      </div>
    </section>
  );
}
