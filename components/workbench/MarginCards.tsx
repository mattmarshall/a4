"use client";

/**
 * The margin's readouts (margin-marks spec): a row's readout, for the line
 * focus's lens rail (line-focus spec), with the row and the stack's reading,
 * then its findings or the other readings, and its actions; and the page
 * card, which sits left of the page mark, framed in the desk style, and stays
 * open while the pointer is over it.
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

/** A card's position left of its mark, kept inside the window. */
function placement(bounds: A4Bounds): CSSProperties {
  const left = Math.max(8, bounds.left - WIDTH - GAP);
  const top = Math.max(8, Math.min(bounds.top + bounds.height / 2 - 40, window.innerHeight - 260));
  return { left, top };
}

function Frame({
  label,
  bounds,
  onEnter,
  onLeave,
  children,
}: {
  label: string;
  bounds: A4Bounds;
  onEnter: () => void;
  onLeave: () => void;
  children: ReactNode;
}) {
  return (
    <section
      className={`${styles.card} ${deco.frame}`}
      style={placement(bounds)}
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

/**
 * A row's readout, for the lens's rail: the row and columns used and the
 * stack's reading on the first line; its findings, or the other readings, on
 * the second; and its actions. Text that doesn't fit ends in an ellipsis.
 */
export function RowReadout({
  row,
  stack,
  cols,
  reference,
  restateAt,
  marked,
  onPage,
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
  /** The term marked on this sheet, if any. */
  marked: string | null;
  onPage: boolean;
  onGoTo: (row: number) => void;
  onMark: (term: string) => void;
  onTogglePage: () => void;
}) {
  const { first, rest } = rowReadings(row, stack, { reference, restateAt });
  const target = row.findings.find((f) => f.kind === "restates" || f.kind === "duplicate");
  const term = row.repeated[0]?.term ?? null;
  const heading = rowHeading(row, cols);
  return (
    <div className={styles.readout}>
      <div className={styles.readings}>
        <p className={styles.line}>
          <span className={styles.heading}>{heading}</span>
          <span className={styles.sep} aria-hidden="true">
            {" · "}
          </span>
          {first}
        </p>
        <p className={`${styles.line} ${styles.rest}`}>
          {row.findings.length
            ? row.findings.map((f) => (
                <span key={f.kind} className={styles.finding}>
                  <span className={deco.lozenge} data-level={f.level} aria-hidden="true" />
                  {findingSentence(f, cols)}
                </span>
              ))
            : rest.join(" · ")}
        </p>
      </div>
      <div className={styles.readoutActions}>
        {target && "row" in target ? (
          <button type="button" className={styles.action} onClick={() => onGoTo(target.row)}>
            {goToRow(target.row)}
          </button>
        ) : null}
        {term ? (
          <button type="button" className={styles.action} aria-pressed={marked === term} onClick={() => onMark(term)}>
            {markTerm(term, marked === term)}
          </button>
        ) : null}
        <button type="button" className={styles.action} aria-pressed={onPage} onClick={onTogglePage}>
          {onPage ? MARGIN_WORDS.hideFromPage : MARGIN_WORDS.showOnPage}
        </button>
      </div>
    </div>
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
