"use client";

/**
 * The Letters demo's guide (letters-demo spec, "The guide" and "Where the
 * guide sits"): an A8 card at the desk's bottom-left naming the visitor's
 * next step, while the letter view lights the button that does it. Where the
 * card would cover a sheet, or the visitor hid it, it folds into a tab that
 * still names the step. The step's words are a polite live region, and the
 * lit button names them as its description.
 */

import { useEffect, useRef, useState } from "react";
import type { A4Bounds } from "@/lib/render";
import deco from "../deco.module.css";
import { GUIDE_STEPS, GUIDE_TASKS, WALKTHROUGH_WORDS as W } from "../walkthrough-copy";
import { GUIDE_STEP_ID } from "./demo-guide";
import styles from "./DemoGuide.module.css";

/** An A8 card at 2.4 CSS px per mm, and its distance from the desk's edges. */
const CARD = { width: 125, height: 178, inset: 16 } as const;

/**
 * Whether the card fits in the desk frame's bottom-left corner, 16 px clear
 * of every page, or "unknown" while a page isn't drawn yet. The test spans
 * the desk's whole height, since the pages scroll past the corner.
 */
function cardFit(frame: Element, pages: readonly (A4Bounds | null)[]): boolean | "unknown" {
  const desk = frame.getBoundingClientRect();
  if (desk.height < CARD.height + 2 * CARD.inset || desk.width < CARD.width + 2 * CARD.inset) return false;
  const left = desk.left + CARD.inset;
  const clear = left + CARD.width + CARD.inset;
  let unknown = false;
  for (const page of pages) {
    if (!page) unknown = true;
    else if (page.width > 0 && page.left < clear && page.left + page.width > left) return false;
  }
  return unknown ? "unknown" : true;
}

export interface DemoGuideProps {
  /** The step to show, from `guideStep` (demo-guide.ts). */
  step: number;
  /** Each shown sheet's page box (`pageBounds()`), or null before it's drawn. */
  pages: () => readonly (A4Bounds | null)[];
  /** The visitor folded the card into its tab. */
  folded: boolean;
  onFold: (folded: boolean) => void;
  /** I've read it, on the first step. */
  onRead: () => void;
  /** Replay intro, on the last. */
  onReplay: () => void;
  /** Changes when the deck closes, so focus moves to the guide. */
  focusKey: number;
}

export function DemoGuide({ step, pages, folded, onFold, onRead, onReplay, focusKey }: DemoGuideProps) {
  const root = useRef<HTMLElement>(null);
  const [fits, setFits] = useState(false);
  const latestPages = useRef(pages);
  latestPages.current = pages;
  const copy = GUIDE_STEPS[step] ?? GUIDE_STEPS[0];

  // Measure on mount, when the desk or a sheet resizes, and when the window does;
  // while a page isn't drawn yet, again each frame for up to two seconds.
  useEffect(() => {
    const frame = root.current?.closest(".desk-frame");
    if (!frame) return;
    let retry = 0;
    let tries = 0;
    const measure = () => {
      cancelAnimationFrame(retry);
      const fit = cardFit(frame, latestPages.current());
      setFits(fit === true);
      if (fit === "unknown" && tries++ < 120) retry = requestAnimationFrame(measure);
    };
    const remeasure = () => {
      tries = 0;
      measure();
    };
    remeasure();
    const observer = new ResizeObserver(remeasure);
    observer.observe(frame);
    for (const sheet of frame.querySelectorAll(".sheet-col")) observer.observe(sheet);
    window.addEventListener("resize", remeasure);
    return () => {
      cancelAnimationFrame(retry);
      observer.disconnect();
      window.removeEventListener("resize", remeasure);
    };
  }, []);

  // After the deck has closed: the dialog first puts focus back where it was when it opened.
  useEffect(() => {
    if (focusKey === 0) return;
    const timer = setTimeout(() => root.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [focusKey]);

  if (!copy) return null;
  const action = copy.button
    ? { label: copy.button, onClick: step === GUIDE_STEPS.length - 1 ? onReplay : onRead }
    : null;
  const words = (
    <p id={GUIDE_STEP_ID} className="visually-hidden" aria-live="polite">
      {copy.title}. {copy.body}
    </p>
  );
  const tabText = step < GUIDE_TASKS ? `${W.tab(step)} · ${copy.title}` : W.tab(step);

  if (!fits || folded) {
    return (
      <section ref={root} className={styles.tab} aria-label={W.guide} tabIndex={-1} data-print="hide">
        {words}
        {fits ? (
          <button type="button" className={`btn ${styles.tabLabel}`} onClick={() => onFold(false)} title={W.tabHint}>
            {tabText}
          </button>
        ) : (
          <span className={styles.tabLabel} title={copy.body}>
            {tabText}
          </span>
        )}
        {action ? (
          <button type="button" className={`btn btn-outline ${styles.tabAction}`} onClick={action.onClick}>
            {action.label}
          </button>
        ) : null}
      </section>
    );
  }

  return (
    <section ref={root} className={styles.guide} aria-label={W.guide} tabIndex={-1} data-print="hide">
      {words}
      <div className={`${deco.frame} ${styles.frame}`}>
        <div className={`${deco.frameGap} ${styles.ivory}`}>
          <div className={deco.frameBody}>
            <div className={`${deco.frameContent} ${styles.ivory} ${styles.body}`}>
              <div className={styles.head}>
                <span className={`${deco.engraved} ${styles.label}`}>
                  {W.guide}
                  {step < GUIDE_TASKS ? ` · ${step + 1}/${GUIDE_TASKS}` : null}
                </span>
                <button type="button" className={styles.hide} onClick={() => onFold(true)} title={W.hideHint}>
                  {W.hide}
                </button>
              </div>
              <div className={styles.rule} />
              <p className={styles.title} aria-hidden="true">
                {copy.title}
              </p>
              <p className={styles.text} aria-hidden="true">
                {copy.body}
              </p>
              {action ? (
                <button type="button" className={styles.action} onClick={action.onClick}>
                  {action.label}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
