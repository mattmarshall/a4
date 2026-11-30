/**
 * The desk's records in English: letter states and broken seals, lint
 * outcomes, files that can't be read, and stacks. The app, the `a4` command,
 * and the mailroom all say these things, so they say them the same way.
 *
 * Like analysis-copy.ts, it imports lib/ by relative path, so the `a4`
 * command can load it under Node without the app's path aliases.
 */

import {
  BrokenSeal,
  LabelProblem,
  type Letter,
  LetterState,
  LintOutcome,
  type SealVerdict,
  type StackReport,
  Unreadable,
} from "../lib/desk/index.ts";
import { plural } from "./analysis-copy.ts";

/** A lint or stack outcome, as one word. */
export const OUTCOME_WORD: Readonly<Record<LintOutcome, string>> = {
  [LintOutcome.UNSPECIFIED]: "?",
  [LintOutcome.PASS]: "pass",
  [LintOutcome.WARN]: "warn",
  [LintOutcome.FAIL]: "fail",
};

/** Why a file can't be read, as a predicate: "the file is …". */
export const UNREADABLE_WORDS: Readonly<Record<Unreadable, string>> = {
  [Unreadable.UNSPECIFIED]: "",
  [Unreadable.TOO_LARGE]: "larger than 1 MiB",
  [Unreadable.NOT_UTF8]: "not UTF-8 text",
};

/** A letter's state, as the Letters group and `a4 letters` name it. */
export const LETTER_STATE_LABEL: Readonly<Record<LetterState, string>> = {
  [LetterState.UNSPECIFIED]: "Letter",
  [LetterState.DRAFT]: "Draft",
  [LetterState.ACCEPTED]: "Accepted",
  [LetterState.RETURNED]: "Returned",
  [LetterState.BROKEN]: "Broken seal",
};

/** Why a seal is broken, as a predicate: "the letter …". */
export const BROKEN_SEAL_REASON: Readonly<Record<BrokenSeal, string>> = {
  [BrokenSeal.UNSPECIFIED]: "has a seal that can’t be checked",
  [BrokenSeal.CHANGED]: "changed after it was sealed",
  [BrokenSeal.UNREADABLE_POSTMARK]: "has a postmark that can’t be read",
  [BrokenSeal.UNREADABLE_LETTER]: "can’t be read",
};

/** A page's file name within its stack. */
const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** "1.75 of 3 pages", or "1.75 pages" without a budget. */
export function stackUse(stack: StackReport): string {
  const budget = stack.labelProblem === LabelProblem.UNSPECIFIED ? stack.label?.budgetPages : undefined;
  return budget ? `${stack.pagesUsed} of ${plural(budget, "page")}` : plural(stack.pagesUsed, "page");
}

const LABEL_PROBLEM: Readonly<Record<LabelProblem, string>> = {
  [LabelProblem.UNSPECIFIED]: "",
  [LabelProblem.MISSING]: "no label: stack.json is missing",
  [LabelProblem.UNREADABLE]: "no label: stack.json isn’t a stack label",
  [LabelProblem.NO_BUDGET]: "no budget: stack.json gives no page budget",
};

/**
 * Every problem with a stack, most severe first: its budget, pages over their
 * size or unreadable, its label, and lines said twice. Each starts lowercase,
 * for a list; capitalize one to show it alone.
 */
export function stackProblems(stack: StackReport): string[] {
  const problems: string[] = [];
  if (stack.overByPages > 0) problems.push(`${plural(stack.overByPages, "page")} over its budget`);
  for (const page of stack.pages) {
    if (page.unreadable !== Unreadable.UNSPECIFIED) {
      problems.push(`${fileName(page.path)} is ${UNREADABLE_WORDS[page.unreadable]}`);
    } else if (page.rowsUsed > page.pageRows) {
      problems.push(`${fileName(page.path)} is ${plural(page.rowsUsed - page.pageRows, "row")} over its page`);
    }
  }
  if (stack.labelProblem !== LabelProblem.UNSPECIFIED) problems.push(LABEL_PROBLEM[stack.labelProblem]);
  for (const line of stack.repeatedLines) {
    const where = line.pages.map((p, i) => `${fileName(p)}:${line.lines[i] ?? 0}`).join(" and ");
    problems.push(`a line repeats on ${where}`);
  }
  return problems;
}

/** After a seal, in the app: the verdict, and the letter by its label. */
export function sealedNotice(verdict: SealVerdict, label: string | null): string {
  return `Sealed: ${verdict} “${label ?? "the letter"}”.`;
}

/** What Postmark… says: a postmark's fields, and what it means. */
export const POSTMARK_WORDS = {
  meaning:
    "A postmark records who read this letter and what they decided, for these exact bytes. It doesn’t make the letter true.",
  verdict: "Verdict",
  signer: "Signed by",
  reason: "Reason",
  sealed: "Sealed",
  digest: "Digest",
  digestSealed: "Digest when sealed",
  digestNow: "Digest now",
  parent: "Parent",
  unreadable: "The postmark can’t be read, so the seal can’t be checked.",
  draft: "This letter has no postmark yet: it’s a draft.",
  letterUnreadable: "can’t be read",
} as const;

/** A postmark's time, to the minute, in UTC: "2026-11-30 09:30 UTC". */
export function sealedAtUtc(ms: number): string {
  const iso = new Date(ms).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

/** A postmark's parent: the earlier letter's file name, or why there's none to name. */
export function postmarkParent(parentDigest: string, parentName: string | null): string {
  if (!parentDigest) return "None: no letter was accepted before it";
  return parentName ?? "A letter that isn’t in this folder";
}

/** What Next session… says. */
export const NEXT_SESSION_WORDS = {
  title: "What the next session receives",
  meaning:
    "The newest accepted letter whose seal is intact, then a note for each letter returned since: exactly what a4 letters --latest prints. Drafts and broken seals are never delivered.",
  none: "Nothing would be delivered yet: no letter is accepted with its seal intact.",
} as const;

/** The letter view's controls and their hints. */
export const LETTER_VIEW_WORDS = {
  letters: "Letters",
  lettersHint: "Every letter in this folder, newest first",
  noLetters: "No letters in this folder",
  workbench: "Workbench",
  workbenchHint: "The full workbench: lenses, metrics, menus, and every page",
  showChanges: "Show changes",
  hideChanges: "Hide changes",
  showChangesHint: "Mark the lines that aren’t in the letter before this one",
  seal: "Seal…",
  sealHint: "Accept or return this letter",
  postmark: "Postmark…",
  postmarkHint: "Who sealed this letter, when, and the digest of the bytes they sealed",
  nextSession: "Next session…",
  nextSessionHint: "Exactly what the next agent session receives from this folder",
} as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The UTC date and time a letter's name starts with ("2026-11-29-1747-…"), or null. */
function letterDate(path: string): { day: string; time: string; key: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})/.exec(fileName(path));
  if (!m) return null;
  const [, year, month, day, hour, minute] = m;
  const monthName = MONTHS[Number(month) - 1];
  if (!monthName) return null;
  return { day: `${monthName} ${Number(day)}`, time: `${hour}:${minute} UTC`, key: `${year}-${month}-${day}` };
}

/** Whether two letters are named for the same UTC date, so their captions need the time. */
export function sameLetterDay(a: string, b: string): boolean {
  const da = letterDate(a);
  return da !== null && da.key === letterDate(b)?.key;
}

/** A sealed letter's signer, when its state names one (accepted or returned). */
function signerOf(letter: Letter): string | null {
  const signed = letter.state === LetterState.ACCEPTED || letter.state === LetterState.RETURNED;
  return signed && letter.postmark?.signer ? letter.postmark.signer : null;
}

/** A sheet's caption in the letter view: "Accepted · Nov 29 · Dana", with the UTC time when `withTime`. */
export function letterCaption(letter: Letter, withTime: boolean): string {
  const date = letterDate(letter.path);
  const when = date && withTime ? `${date.day} ${date.time}` : date?.day;
  return [LETTER_STATE_LABEL[letter.state], when, signerOf(letter)]
    .filter((part): part is string => Boolean(part))
    .join(" · ");
}

/** A letter's date in the Letters list: "Nov 29 17:47 UTC". */
export function letterListDate(path: string): string {
  const date = letterDate(path);
  return date ? `${date.day} ${date.time}` : fileName(path);
}

/** Under a draft: "Fits · 28 of 60 rows", or "3 rows over · 63 of 60 rows". */
export function letterFit(rowsUsed: number, rows: number): string {
  const of = `${rowsUsed} of ${rows} rows`;
  return rowsUsed > rows ? `${plural(rowsUsed - rows, "row")} over · ${of}` : `Fits · ${of}`;
}

/** Under a sealed letter: "Accepted by Dana", "Returned by Dana: <reason>", or "Broken seal". */
export function sealedLine(letter: Letter): string {
  const state = LETTER_STATE_LABEL[letter.state];
  const signer = signerOf(letter);
  if (!signer) return state;
  const reason = letter.state === LetterState.RETURNED && letter.postmark?.reason ? `: ${letter.postmark.reason}` : "";
  return `${state} by ${signer}${reason}`;
}

/** A control the letter view can show, outside any notice above the sheets. */
export type LetterViewControl = "letters" | "workbench" | "showChanges" | "seal" | "postmark" | "nextSession";

/**
 * The letter view's controls for an opened letter in `state`, in order:
 * Letters and Workbench, then the line under the letter. Show changes needs a
 * letter before it; a draft offers Seal…, and a sealed letter Postmark… and
 * Next session…. With any notice's own controls, it stays within 7 (the
 * letter-view spec's control budget).
 */
export function letterViewControls(state: LetterState, hasBefore: boolean): LetterViewControl[] {
  return [
    "letters",
    "workbench",
    ...(hasBefore ? (["showChanges"] as const) : []),
    ...(state === LetterState.DRAFT ? (["seal"] as const) : (["postmark", "nextSession"] as const)),
  ];
}
