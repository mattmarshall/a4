"use client";

/**
 * The margin's controls on the desk (margin-reel spec): "Margin shows", a
 * native select of the stacks, mirrored by the reel; and Markers. The selects
 * are the source of truth: keyboards, screen readers, and touch use them, and
 * the reel only turns them. The reel loads on first use (ReelCanvas), and its
 * canvas is hidden from assistive technology.
 */

import { useEffect, useRef } from "react";
import { MARGIN_STACKS, MARKERS_MODES, type MarginStack, type MarkersMode } from "@/lib/page";
import { MARGIN_WORDS } from "../margin-copy";
import styles from "./MarginReel.module.css";

import type { Reel } from "@/lib/render";

/** How long the reel stays on screen before its renderer loads. */
const SETTLE_MS = 400;

/**
 * The reel itself, loaded on first use: it mirrors `stack`, and at rest it
 * chooses a stack through `onStack`, as the select would. If it can't load,
 * the select works alone.
 */
function ReelCanvas({
  stack,
  onStack,
  light,
}: {
  stack: MarginStack;
  onStack: (stack: MarginStack) => void;
  light: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reel = useRef<Reel | null>(null);
  // The latest props, read by the reel's callback and on load.
  const latest = useRef({ stack, onStack, light });
  latest.current = { stack, onStack, light };

  useEffect(() => {
    let disposed = false;
    // Load once the reel has stayed on screen a moment: a workbench that gives way at once (the Letters
    // demo opening its letter) never fetches it.
    const timer = setTimeout(() => void load(), SETTLE_MS);
    const load = () =>
      import("@/lib/render/reel")
        .then(async ({ createReel }) => {
          const el = canvas.current;
          if (!el || disposed) return;
          const made = await createReel(el, {
            names: MARGIN_STACKS.map((s) => MARGIN_WORDS.stacks[s]),
            index: MARGIN_STACKS.indexOf(latest.current.stack),
            light: latest.current.light,
            choose: (i) => {
              const next = MARGIN_STACKS[i];
              if (next) latest.current.onStack(next);
            },
          });
          if (disposed) made.dispose();
          else reel.current = made;
        })
        .catch(() => {
          // The select works alone.
        });
    return () => {
      disposed = true;
      clearTimeout(timer);
      reel.current?.dispose();
      reel.current = null;
    };
  }, []);

  useEffect(() => {
    reel.current?.show(MARGIN_STACKS.indexOf(stack));
  }, [stack]);
  useEffect(() => {
    reel.current?.setLight(light);
  }, [light]);

  return <canvas ref={canvas} className={styles.reel} aria-hidden="true" tabIndex={-1} />;
}

export function MarginReel({
  stack,
  onStack,
  markers,
  onMarkers,
  light,
}: {
  stack: MarginStack;
  onStack: (stack: MarginStack) => void;
  markers: MarkersMode;
  onMarkers: (mode: MarkersMode) => void;
  /** The desk lamp's azimuth, so the reel is lit like the paper. */
  light: number;
}) {
  return (
    <div className={styles.controls} data-print="hide">
      <ReelCanvas stack={stack} onStack={onStack} light={light} />
      <div className={styles.selects}>
        <label className={styles.field} title={MARGIN_WORDS.marginHint}>
          <span>{MARGIN_WORDS.marginShows}</span>
          <select
            className="select"
            value={stack}
            onChange={(e) => {
              const next = MARGIN_STACKS.find((s) => s === e.target.value);
              if (next) onStack(next);
            }}
          >
            {MARGIN_STACKS.map((s) => (
              <option key={s} value={s}>
                {MARGIN_WORDS.stacks[s]}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field} title={MARGIN_WORDS.markersHint}>
          <span>{MARGIN_WORDS.markers}</span>
          <select
            className="select"
            value={markers}
            onChange={(e) => {
              const next = MARKERS_MODES.find((m) => m === e.target.value);
              if (next) onMarkers(next);
            }}
          >
            {MARKERS_MODES.map((m) => (
              <option key={m} value={m}>
                {MARGIN_WORDS.modes[m]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
