"use client";

/**
 * React wrapper for the <a4-sheet> custom element. Defines the element on the
 * client (it can't be evaluated during server rendering), mirrors props to
 * attributes, sets `value` only when it differs, and forwards events.
 *
 * Attributes are requested values: after the user orbits or folds, the sheet
 * shows something else, and writing a prop's value again resets it. So a
 * prop is written whenever it differs from what this wrapper last wrote, not
 * from the element's current attribute (sheet-sync.ts).
 */

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { PaperId, PresetId } from "@/lib/page";
import {
  A4_EVENTS,
  defineSheetElement,
  toAttributes,
  type A4AttributeName,
  type A4Bounds,
  type A4Highlight,
  type A4MarkDetail,
  type A4Marks,
  type A4Plane,
  type A4Render,
  type A4RenderRequest,
  type A4Spotlight,
  type A4SheetElement,
  type A4ViewChange,
  type LensAttr,
  type Pose,
} from "@/lib/render";
import { attributeWrites, diffPlanes } from "./sheet-sync";

/** What the page can ask of a sheet; each call waits until the element is defined. */
export interface A4SheetHandle {
  focus(): void;
  /** Focus the sheet and select [start, end) of its text. */
  select(start: number, end: number): void;
  /** Play the letter fold. */
  fold(): void;
  /** The caret's offset in the text, or null before the element is ready. */
  caretOffset(): number | null;
  /** A row's mark, or the page mark, in client coordinates; null before the element is ready. */
  markBounds(row: number | "page"): A4Bounds | null;
  /** The page's box in client coordinates (the paper itself in 3D); null before it's drawn. */
  pageBounds(): A4Bounds | null;
  /**
   * Shade the page around a row of `text` (line-focus spec), drawn at once;
   * null clears the shade. A spotlight for another grid clears it too.
   */
  spotlight(text: string, spot: A4Spotlight | null): void;
  /** Paint rows `first` to `last` onto `canvas` at `cellPx` CSS px per cell; false before the element is ready, or for rows outside its grid. */
  paintRows(canvas: HTMLCanvasElement, first: number, last: number, cellPx: number): boolean;
}

export interface A4SheetProps {
  value: string;
  onValue: (value: string) => void;
  preset: PresetId;
  /** The paper, down the fold ladder (default A4). */
  size?: PaperId | undefined;
  /** A built-in lens, or `modelLens(name)` to show the plane named `name`. */
  lens: LensAttr;
  /** Model planes by name, shown with `lens="model:<name>"`. */
  planes?: Readonly<Record<string, A4Plane>> | undefined;
  render: A4RenderRequest;
  pose: Pose;
  tilt: number;
  turn: number;
  light: number;
  /** CSS px per mm, or null to fit. */
  zoom: number | null;
  grid: boolean;
  label: string;
  /** Stop editing (a sealed letter); selecting and copying still work. */
  readOnly?: boolean | undefined;
  className?: string | undefined;
  /** The margin's row marks, for the text they name; null shows the gray gauge. */
  marks?: A4Marks | null | undefined;
  /** shown, muted, or hidden. */
  marksMode?: "shown" | "muted" | "hidden" | undefined;
  /** The row the lens is limited to, or -1 (the default) for every row. */
  lensRow?: number | undefined;
  /** Highlighted spans of `text`; null clears them. */
  highlights?: { readonly text: string; readonly ranges: readonly A4Highlight[] } | null | undefined;
  onFocus?: () => void;
  /** The pointer reached a mark, or left the marks. */
  onMark?: (detail: A4MarkDetail) => void;
  onRender?: (render: A4Render) => void;
  onViewChange?: (view: A4ViewChange) => void;
  onPoseChange?: (pose: Pose) => void;
}

let defining: Promise<void> | null = null;
function ensureDefined(): Promise<void> {
  defining ??= defineSheetElement();
  return defining;
}

function syncPlanes(
  el: A4SheetElement,
  planes: Readonly<Record<string, A4Plane>> | undefined,
  shown: Map<string, A4Plane>,
) {
  const { set, remove } = diffPlanes(planes, shown);
  for (const [name, plane] of set) {
    try {
      el.setPlane(name, plane);
      shown.set(name, plane);
    } catch {
      // A plane for another preset: leave it off rather than crash the page.
    }
  }
  for (const name of remove) {
    el.removePlane(name);
    shown.delete(name);
  }
}

export const A4Sheet = forwardRef<A4SheetHandle, A4SheetProps>(function A4Sheet(props, ref) {
  const host = useRef<A4SheetElement | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useImperativeHandle(ref, () => {
    /** Run `act` on the element once it is defined (calls before then would hit a plain element). */
    const whenDefined = (act: (el: A4SheetElement) => void) => {
      void ensureDefined().then(() => {
        const el = host.current;
        if (el) act(el);
      });
    };
    return {
      focus: () => whenDefined((el) => el.focus()),
      select: (start, end) =>
        whenDefined((el) => {
          el.focus();
          el.setSelectionRange(start, end);
        }),
      fold: () => whenDefined((el) => el.fold()),
      caretOffset: () => {
        const el = host.current;
        return el && typeof el.selectionStart === "number" ? el.selectionStart : null;
      },
      markBounds: (row) => {
        const el = host.current;
        return el && typeof el.markBounds === "function" ? el.markBounds(row) : null;
      },
      pageBounds: () => {
        const el = host.current;
        return el && typeof el.pageBounds === "function" ? el.pageBounds() : null;
      },
      spotlight: (text, spot) => {
        const el = host.current;
        if (!el || typeof el.setSpotlight !== "function") return;
        if (!spot) {
          el.clearSpotlight();
          return;
        }
        try {
          el.setSpotlight(text, spot);
        } catch {
          // A row past this sheet's grid (a preset change mid-focus): shade nothing rather than crash.
          el.clearSpotlight();
        }
      },
      paintRows: (canvas, first, last, cellPx) => {
        const el = host.current;
        if (!el || typeof el.paintRows !== "function") return false;
        try {
          el.paintRows(canvas, first, last, cellPx);
          return true;
        } catch {
          return false;
        }
      },
    };
  }, []);

  useEffect(() => {
    void ensureDefined();
  }, []);

  // Events (read callbacks through a ref so listeners are attached once).
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const onInput = () => latest.current.onValue(el.value);
    const onFocus = () => latest.current.onFocus?.();
    const onRender = (e: CustomEvent<A4Render>) => latest.current.onRender?.(e.detail);
    const onView = (e: CustomEvent<A4ViewChange>) => latest.current.onViewChange?.(e.detail);
    const onPose = (e: CustomEvent<Pose>) => latest.current.onPoseChange?.(e.detail);
    const onMark = (e: CustomEvent<A4MarkDetail>) => latest.current.onMark?.(e.detail);
    el.addEventListener("input", onInput);
    el.addEventListener(A4_EVENTS.focus, onFocus);
    // Any press on the sheet (typing target, drag, or orbit) also makes it active.
    el.addEventListener("pointerdown", onFocus);
    el.addEventListener(A4_EVENTS.render, onRender);
    el.addEventListener(A4_EVENTS.viewChange, onView);
    el.addEventListener(A4_EVENTS.poseChange, onPose);
    el.addEventListener(A4_EVENTS.mark, onMark);
    return () => {
      el.removeEventListener("input", onInput);
      el.removeEventListener(A4_EVENTS.focus, onFocus);
      el.removeEventListener("pointerdown", onFocus);
      el.removeEventListener(A4_EVENTS.render, onRender);
      el.removeEventListener(A4_EVENTS.viewChange, onView);
      el.removeEventListener(A4_EVENTS.poseChange, onPose);
      el.removeEventListener(A4_EVENTS.mark, onMark);
    };
  }, []);

  // Marks and highlights: set when they change (by identity), cleared when null.
  const { marks, highlights } = props;
  useEffect(() => {
    let cancelled = false;
    void ensureDefined().then(() => {
      const el = host.current;
      if (cancelled || !el) return;
      if (!marks) {
        el.clearMarks();
        return;
      }
      try {
        el.setMarks(marks);
      } catch {
        // Marks for another preset's grid: show the gray gauge rather than crash the page.
        el.clearMarks();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [marks]);
  useEffect(() => {
    let cancelled = false;
    void ensureDefined().then(() => {
      const el = host.current;
      if (cancelled || !el) return;
      if (highlights) el.setHighlights(highlights.text, highlights.ranges);
      else el.clearHighlights();
    });
    return () => {
      cancelled = true;
    };
  }, [highlights]);

  // Value: only when it differs, so the caret stays put while typing.
  useEffect(() => {
    const el = host.current;
    if (el && el.value !== props.value) el.value = props.value;
  }, [props.value]);

  // Planes: set new or changed ones (by identity), remove ones that are gone.
  const shownPlanes = useRef(new Map<string, A4Plane>());
  const { planes } = props;
  useEffect(() => {
    let cancelled = false;
    void ensureDefined().then(() => {
      const el = host.current;
      if (cancelled || !el) return;
      syncPlanes(el, planes, shownPlanes.current);
    });
    return () => {
      cancelled = true;
    };
  }, [planes]);

  // Attributes: each prop that changed since this wrapper last wrote it.
  const written = useRef(new Map<A4AttributeName, string | null>());
  const { preset, lens, render, pose, tilt, turn, light, zoom, grid, label } = props;
  const readOnly = props.readOnly ?? false;
  const size = props.size ?? "a4";
  const marksMode = props.marksMode ?? "shown";
  const lensRow = props.lensRow ?? -1;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const attrs = toAttributes({
      preset,
      size,
      lens,
      render,
      foldBottom: pose.foldBottom,
      foldTop: pose.foldTop,
      curl: pose.curl,
      tilt,
      turn,
      light,
      zoom,
      grid,
      label,
      readOnly,
      marks: marksMode,
      lensRow,
    });
    for (const [name, value] of attributeWrites(attrs, written.current)) {
      if (value === null) el.removeAttribute(name);
      else el.setAttribute(name, value);
      written.current.set(name, value);
    }
  }, [preset, size, lens, render, pose, tilt, turn, light, zoom, grid, label, readOnly, marksMode, lensRow]);

  return <a4-sheet ref={host} class={props.className} />;
});
