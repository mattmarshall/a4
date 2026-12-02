"use client";

/**
 * The letter view's pieces (letter-view spec): the bar above the sheets
 * (Letters, Workbench, and any note such as the demo's), each sheet's caption
 * in words, and the one line under the opened letter. The Workbench owns the
 * state and the commands; these only say what's there and call back.
 */

import type { ReactNode } from "react";
import { type Letter, LetterState } from "@/lib/desk";
import {
  LETTER_STATE_LABEL,
  LETTER_VIEW_WORDS as W,
  letterCaption,
  letterFit,
  letterListDate,
  type LetterViewControl,
  letterViewControls,
  sealedLine,
} from "./desk-copy";
import { Menu, MenuItem } from "./Menu";
import { GUIDE_STEP_ID } from "./workbench/demo-guide";

/** A letter's topic, from its name: "2026-11-29-1747-rate-limits.md" is "rate-limits". */
function topicOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  return name.replace(/^\d{4}-\d{2}-\d{2}-\d{4}-/, "").replace(/(\.a[56])?\.md$/, "");
}

/** Above the sheets: Letters on the left; any note, then Workbench, on the right. */
export function LetterViewBar({
  letters,
  current,
  onOpen,
  onWorkbench,
  note,
}: {
  /** The folder's letters, oldest first, as the folder lists them. */
  letters: readonly Letter[];
  /** The opened letter's path. */
  current: string;
  onOpen: (path: string) => void;
  onWorkbench: () => void;
  note?: ReactNode;
}) {
  const newestFirst = [...letters].reverse();
  return (
    <nav className="letter-bar" aria-label="Letter view" data-print="hide">
      <Menu label={W.letters} title={W.lettersHint} align="left" className="letter-menu">
        {(close) =>
          newestFirst.length ? (
            newestFirst.map((letter) => (
              <MenuItem
                key={letter.path}
                kind="radio"
                checked={letter.path === current}
                close={close}
                onSelect={() => onOpen(letter.path)}
                title={letter.path}
              >
                <strong>{letterListDate(letter.path)}</strong>
                <span>
                  {LETTER_STATE_LABEL[letter.state]} · {topicOf(letter.path)}
                </span>
              </MenuItem>
            ))
          ) : (
            <p className="menu-heading">{W.noLetters}</p>
          )
        }
      </Menu>
      <div className="letter-bar-end">
        {note}
        <button type="button" className="btn" onClick={onWorkbench} title={W.workbenchHint}>
          {W.workbench}
        </button>
      </div>
    </nav>
  );
}

/** A sheet's caption: "Accepted · Nov 29 · Dana", with the letter's path as its tooltip. */
export function LetterCaption({ letter, withTime }: { letter: Letter; withTime: boolean }) {
  return (
    <span className="letter-caption" title={letter.path}>
      {letterCaption(letter, withTime)}
    </span>
  );
}

/**
 * Under the opened letter: a draft's fit, Show changes, and Seal…; or a
 * sealed letter's state and signer, Show changes, Postmark…, and Next
 * session…. Show changes is offered only when a letter is before it. In the
 * Letters demo, the guide's step lights one of them (`lit`), which names the
 * guide's words as its description.
 */
export function LetterLine({
  letter,
  rowsUsed,
  rows,
  hasBefore,
  showChanges,
  onToggleChanges,
  onSeal,
  onPostmark,
  onNextSession,
  lit = null,
}: {
  letter: Letter;
  /** The opened letter's rows used, as it is now (a draft follows edits). */
  rowsUsed: number;
  /** Its page's rows. */
  rows: number;
  hasBefore: boolean;
  showChanges: boolean;
  onToggleChanges: () => void;
  onSeal: () => void;
  onPostmark: () => void;
  onNextSession: () => void;
  /** The button the demo's guide lights, if any. */
  lit?: LetterViewControl | null;
}) {
  const controls = letterViewControls(letter.state, hasBefore);
  const guide = (control: LetterViewControl) =>
    lit === control ? { "data-guide-lit": "", "aria-describedby": GUIDE_STEP_ID } : {};
  const draft = letter.state === LetterState.DRAFT;
  return (
    <div className="letter-line" data-print="hide">
      <span className="letter-line-status" data-over={draft && rowsUsed > rows ? "" : undefined}>
        {draft ? letterFit(rowsUsed, rows) : sealedLine(letter)}
      </span>
      <span className="letter-line-actions">
        {controls.includes("showChanges") ? (
          <button
            type="button"
            className="btn"
            aria-pressed={showChanges}
            onClick={onToggleChanges}
            title={W.showChangesHint}
            {...guide("showChanges")}
          >
            {showChanges ? W.hideChanges : W.showChanges}
          </button>
        ) : null}
        {controls.includes("seal") ? (
          <button type="button" className="btn btn-outline" onClick={onSeal} title={W.sealHint} {...guide("seal")}>
            {W.seal}
          </button>
        ) : null}
        {controls.includes("postmark") ? (
          <button type="button" className="btn" onClick={onPostmark} title={W.postmarkHint} {...guide("postmark")}>
            {W.postmark}
          </button>
        ) : null}
        {controls.includes("nextSession") ? (
          <button
            type="button"
            className="btn"
            onClick={onNextSession}
            title={W.nextSessionHint}
            {...guide("nextSession")}
          >
            {W.nextSession}
          </button>
        ) : null}
      </span>
    </div>
  );
}
