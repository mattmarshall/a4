"use client";

/**
 * The margin's cards (margin-marks spec): a row's card, with the stack's
 * reading first, the other readings, its findings, and its actions; and the
 * page card. The page card sits left of its mark; a row's card is the
 * caption of its line's lifted strip (line-focus spec), beneath the strip or
 * above it. Each is framed in the desk style, and stays open while the
 * pointer is over it.
 */

import type { CSSProperties, ReactNode } from "react";
import type { PageReadout, RowReading } from "@/lib/analysis";
import type { MarginStack } from "@/lib/page";
import type { A4Bounds } from "@/lib/render";
import { VERDICT_LABEL } from "../analysis-copy";
import deco from "../deco.module.css";
import {
  findingSentence,
  goToRow,
  MARGIN_WORDS,
  markTerm,
  pageLines,
  type ReferenceKind,
  rowHeading,
  rowReadings,
} from "../margin-copy";
import styles from "./MarginCards.module.css";

const WIDTH = 300;
const GAP = 12;
/** The room a card needs above or below a strip, in CSS px. */
const ROOM = 200;

/** Where a card sits against its box: left of a mark, or under or over a strip. */
export type CardPlace = "beside" | "below" | "above";

/** The card's position for `place`, kept inside the window. */
function placement(bounds: A4Bounds, place: CardPlace): CSSProperties {
  if (place === "beside") {
    const left = Math.max(8, bounds.left - WIDTH - GAP);
    const top = Math.max(8, Math.min(bounds.top + bounds.height / 2 - 40, window.innerHeight - 260));
    return { left, top };
  }
  // Aligned to the strip's left edge, on the side asked for unless there's no room for a card there.
  const left = Math.max(8, Math.min(bounds.left, window.innerWidth - WIDTH - 8));
  const roomAbove = bounds.top - GAP;
  const roomBelow = window.innerHeight - (bounds.top + bounds.height + GAP);
  const below =
    place === "below" ? roomBelow >= ROOM || roomBelow >= roomAbove : roomAbove < ROOM && roomBelow > roomAbove;
  if (below) return { left, top: bounds.top + bounds.height + GAP };
  return { left, bottom: window.innerHeight - bounds.top + GAP };
}

function Frame({
  label,
  bounds,
  place = "beside",
  onEnter,
  onLeave,
  children,
}: {
  label: string;
  bounds: A4Bounds;
  place?: CardPlace | undefined;
  onEnter: () => void;
  onLeave: () => void;
  children: ReactNode;
}) {
  return (
    <section
      className={`${styles.card} ${deco.frame}`}
      style={placement(bounds, place)}
      aria-label={label}
      data-print="hide"
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
    >
      <div className={deco.frameGap}>
        <div className={deco.frameBody}>
          <div className={`${deco.frameContent} ${styles.body}`}>{children}</div>
        </div>
      </div>
    </section>
  );
}

export function RowCard({
  row,
  stack,
  cols,
  reference,
  restateAt,
  bounds,
  place,
  marked,
  onPage,
  onEnter,
  onLeave,
  onGoTo,
  onMark,
  onTogglePage,
}: {
  row: RowReading;
  stack: MarginStack;
  cols: number;
  reference: ReferenceKind;
  /** The restating threshold, once the semantic model has scored this text. */
  restateAt: number | null;
  bounds: A4Bounds;
  /** Under or over the line's strip. */
  place: CardPlace;
  /** The term marked on this sheet, if any. */
  marked: string | null;
  onPage: boolean;
  onEnter: () => void;
  onLeave: () => void;
  onGoTo: (row: number) => void;
  onMark: (term: string) => void;
  onTogglePage: () => void;
}) {
  const { first, rest } = rowReadings(row, stack, { reference, restateAt });
  const target = row.findings.find((f) => f.kind === "restates" || f.kind === "duplicate");
  const term = row.repeated[0]?.term ?? null;
  const heading = rowHeading(row, cols);
  return (
    <Frame label={heading} bounds={bounds} place={place} onEnter={onEnter} onLeave={onLeave}>
      <p className={styles.heading}>{heading}</p>
      <p className={styles.first}>{first}</p>
      {rest.map((line) => (
        <p key={line} className={styles.rest}>
          {line}
        </p>
      ))}
      {row.findings.length ? (
        <>
          <div className={styles.rule} />
          <ul className={styles.findings}>
            {row.findings.map((f) => (
              <li key={f.kind}>
                <span className={deco.lozenge} data-level={f.level} aria-hidden="true" />
                {findingSentence(f, cols)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className={styles.actions}>
        {target && "row" in target ? (
          <button type="button" className="btn btn-outline" onClick={() => onGoTo(target.row)}>
            {goToRow(target.row)}
            <span className={deco.chevron} aria-hidden="true" />
          </button>
        ) : null}
        {term ? (
          <button type="button" className="btn btn-outline" aria-pressed={marked === term} onClick={() => onMark(term)}>
            {markTerm(term, marked === term)}
          </button>
        ) : null}
        <button type="button" className="btn btn-outline" aria-pressed={onPage} onClick={onTogglePage}>
          {onPage ? MARGIN_WORDS.hideFromPage : MARGIN_WORDS.showOnPage}
        </button>
      </div>
    </Frame>
  );
}

export function PageCard({
  readout,
  verdict,
  reference,
  bounds,
  onEnter,
  onLeave,
}: {
  readout: PageReadout;
  verdict: keyof typeof VERDICT_LABEL;
  reference: ReferenceKind;
  bounds: A4Bounds;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const heading = `${MARGIN_WORDS.page} · ${VERDICT_LABEL[verdict]}`;
  return (
    <Frame label={heading} bounds={bounds} onEnter={onEnter} onLeave={onLeave}>
      <p className={styles.heading}>{heading}</p>
      {pageLines(readout, reference).map((line, i) => (
        <p key={line} className={i === 0 ? styles.first : styles.rest}>
          {line}
        </p>
      ))}
      <div className={styles.rule} />
      <p className={styles.hint}>{MARGIN_WORDS.hoverHint}</p>
    </Frame>
  );
}
