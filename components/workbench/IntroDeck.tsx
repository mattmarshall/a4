"use client";

/**
 * The Letters demo's introduction (letters-demo spec, "The introduction"): a
 * deck of six A8 cards on the dimmed desk. Next, Enter, or the right arrow
 * deals the next card aside; Back or the left arrow takes one back. Skip the
 * introduction, Esc, or Start on the last card closes it.
 *
 * It's a native modal dialog, so the browser makes everything behind it
 * inert and sends Esc as `cancel`. Its keys stop here, so the workbench's
 * shortcuts don't act behind it, and Tab wraps within it.
 */

import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from "react";
import deco from "../deco.module.css";
import { INTRO_CARDS, WALKTHROUGH_WORDS as W } from "../walkthrough-copy";
import styles from "./IntroDeck.module.css";

/** A card's place: dealt aside to the left, on top, or stacked behind; `depth` counts away from the top. */
function placeOf(card: number, current: number): { place: "dealt" | "current" | "stacked"; depth: number } {
  if (card < current) return { place: "dealt", depth: current - 1 - card };
  if (card > current) return { place: "stacked", depth: card - current };
  return { place: "current", depth: 0 };
}

const FOCUSABLE = "button:not([disabled]), a[href]";

export function IntroDeck({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const [current, setCurrent] = useState(0);
  const last = INTRO_CARDS.length - 1;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      setCurrent(0);
      el.showModal();
      primary.current?.focus();
    } else if (!open && el.open) el.close();
  }, [open]);

  const next = () => (current < last ? setCurrent(current + 1) : onClose());
  const back = () => {
    setCurrent((c) => Math.max(0, c - 1));
    // Back hides on the first card: keep focus on the deck's main button.
    if (current <= 1) primary.current?.focus();
  };

  function onKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    // The workbench's shortcuts listen on the window: nothing behind the deck acts on its keys.
    e.stopPropagation();
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setCurrent((c) => Math.min(last, c + 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      back();
    } else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      next();
    } else if (e.key === "Tab") {
      // Wrap at the ends, so focus never leaves the deck for the browser's own controls.
      const items = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const end = items.at(-1);
      if (!first || !end) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  const card = INTRO_CARDS[current];
  return (
    <dialog
      ref={dialog}
      className={styles.deck}
      aria-label={W.deck}
      onCancel={onClose}
      onKeyDown={onKeyDown}
      data-print="hide"
    >
      <div className={styles.pile}>
        {/* Later cards first, so a card being dealt slides over the one coming up. */}
        {INTRO_CARDS.map((c, i) => ({ c, i }))
          .reverse()
          .map(({ c, i }) => {
            const { place, depth } = placeOf(i, current);
            return (
              <article
                key={c.title}
                className={styles.card}
                data-place={place}
                style={{ "--depth": depth } as CSSProperties}
                aria-hidden={place !== "current"}
                inert={place !== "current"}
                aria-labelledby={place === "current" ? `intro-card-${i}` : undefined}
              >
                <div className={`${deco.frame} ${styles.frame}`}>
                  <div className={`${deco.frameGap} ${styles.ivory}`}>
                    <div className={deco.frameBody}>
                      <div className={`${deco.frameContent} ${styles.ivory} ${styles.body}`}>
                        <p className={`${deco.engraved} ${styles.label}`}>
                          {String(i + 1).padStart(2, "0")} · {c.label}
                        </p>
                        <div className={styles.rule} />
                        <h2 id={`intro-card-${i}`} className={styles.title}>
                          {c.title}
                        </h2>
                        <p className={styles.text}>{c.body}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {card ? `${W.position(current + 1, INTRO_CARDS.length)}: ${card.title}. ${card.body}` : ""}
      </p>
      <div className={styles.controls}>
        <button type="button" className={`btn ${styles.skip}`} onClick={onClose}>
          {W.skip}
        </button>
        <span className={styles.steps}>
          <button
            type="button"
            className="btn"
            onClick={back}
            aria-disabled={current === 0 ? true : undefined}
            data-hidden={current === 0 ? "" : undefined}
          >
            {W.back}
          </button>
          <span className={styles.position}>{W.position(current + 1, INTRO_CARDS.length)}</span>
          <button ref={primary} type="button" className="btn btn-outline" onClick={next}>
            {current < last ? W.next : W.start}
          </button>
        </span>
      </div>
    </dialog>
  );
}
