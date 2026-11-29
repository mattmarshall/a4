/**
 * The mailroom's rules: checking a page, filing a letter, and reading letters
 * for `a4 mailroom`'s MCP tools (cli/mailroom.ts), and listing, showing, and
 * sealing letters for its reviewer role. Results are the records in
 * proto/a4/v1/mailroom.proto. Filing writes only a new draft letter, never
 * over a file. Agents write, people seal: only the reviewer role seals, through
 * the desk's `sealLetter`, and only bytes whose digest the person was shown.
 *
 * Runtime-agnostic, like the rest of the desk: it takes a `FolderFs` and a
 * clock. It isn't re-exported from the desk index, because it imports the
 * mailroom and lint protos, which the app's first load doesn't need.
 */

import { create } from "@bufbuild/protobuf";
import { LintOutcome } from "../gen/a4/v1/lint_pb.js";
import {
  type FiledLetter,
  FiledLetterSchema,
  FilingRefusal,
  type LetterDelivery,
  LetterDeliverySchema,
  type LetterReview,
  LetterReviewSchema,
  type PageCheck,
  PageCheckSchema,
  PendingLetterSchema,
  type ReviewList,
  ReviewListSchema,
  SealRefusal,
  type SealResult,
  SealResultSchema,
} from "../gen/a4/v1/mailroom_pb.js";
import { type PaperId, sizeOfName } from "../page/index.ts";
import { type FolderFs, isFsError } from "../persist/folder/fs.ts";
import { MAX_FILE_BYTES } from "../persist/store/folder.ts";
import { paperEnum } from "../tensor/record.ts";
import { judgeFile, type Judgment, type Outcome, outcomeOf } from "./judge.ts";
import {
  latestDelivery,
  letterDigest,
  letterPathAt,
  LetterState,
  PostmarkExistsError,
  type ReadLetter,
  sealLetter,
  SealRefusedError,
  type SealVerdict,
} from "./letters.ts";

export type { FiledLetter, LetterDelivery, LetterReview, SealResult } from "../gen/a4/v1/mailroom_pb.js";
export {
  FiledLetterSchema,
  FilingRefusal,
  LetterDeliverySchema,
  LetterReviewSchema,
  PageCheckSchema,
  ReviewListSchema,
  SealRefusal,
  SealResultSchema,
} from "../gen/a4/v1/mailroom_pb.js";

const OUTCOME: Record<Outcome, LintOutcome> = {
  pass: LintOutcome.PASS,
  warn: LintOutcome.WARN,
  fail: LintOutcome.FAIL,
};

export type TextProblem = "empty" | "too-large";

/** Why the desk won't take `text`: blank, or over 1 MiB as UTF-8. Null when it will. */
export function textProblem(text: string): TextProblem | null {
  if (text.trim() === "") return "empty";
  if (new TextEncoder().encode(text).length > MAX_FILE_BYTES) return "too-large";
  return null;
}

/** A page's check, and the judgment behind it (for findings in words). */
export interface Checked {
  readonly check: PageCheck;
  readonly judgment: Judgment;
}

/** Judge `text` as the folder view shows it on the Terminal page of `paper`, the way `a4 lint` judges a file. */
export function checkPage(text: string, paper: PaperId = "a4"): Checked {
  const judgment = judgeFile(text, paper);
  const { fit } = judgment;
  const check = create(PageCheckSchema, {
    paper: paperEnum(paper),
    outcome: OUTCOME[outcomeOf(judgment)],
    rowsUsed: fit.rowsUsed,
    pageRows: fit.pageRows,
    overBy: fit.overBy,
    report: judgment.report,
  });
  return { check, judgment };
}

/** The longest topic a letter's name may carry. */
export const MAX_TOPIC = 40;
const TOPIC = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A topic is 1 to 40 characters of a-z and 0-9, with single hyphens inside: never a path. */
export function isTopic(topic: string): boolean {
  return topic.length <= MAX_TOPIC && TOPIC.test(topic);
}

/** How many names one topic gets in one minute: the name, then -2 to -9. */
const NAMES_PER_MINUTE = 9;

export interface FileOptions {
  /** Epoch milliseconds: names the letter by this minute, in UTC. */
  readonly now: number;
  /** Default "letter". */
  readonly topic?: string;
  /** The letter's size (default A4): an A5 letter is a card, filed as `…-<topic>.a5.md`. */
  readonly paper?: PaperId;
}

/** A filing's record, and the judgment behind its check when the text was judged. */
export interface Filing {
  readonly filed: FiledLetter;
  readonly judgment: Judgment | null;
}

/**
 * File `text` as a new draft letter in `.agents/letters/`, exactly as given.
 * Every check comes first, so a refused letter writes nothing. The write is
 * exclusive: a taken name (even one taken a moment ago by another process)
 * moves on to the next number, and no file is ever replaced.
 * @throws FsError for a failure other than a taken name
 */
export async function fileLetter(fs: FolderFs, text: string, options: FileOptions): Promise<Filing> {
  const refuse = (refusal: FilingRefusal, checked: Checked | null = null): Filing => ({
    filed: create(FiledLetterSchema, { refusal, ...(checked ? { check: checked.check } : {}) }),
    judgment: checked?.judgment ?? null,
  });
  const topic = options.topic ?? "letter";
  if (!isTopic(topic)) return refuse(FilingRefusal.BAD_TOPIC);
  const problem = textProblem(text);
  if (problem === "empty") return refuse(FilingRefusal.EMPTY);
  if (problem === "too-large") return refuse(FilingRefusal.TOO_LARGE);
  const paper = options.paper ?? "a4";
  const checked = checkPage(text, paper);
  if (!checked.judgment.fit.fits) return refuse(FilingRefusal.OVER_PAGE, checked);
  const bytes = new TextEncoder().encode(text);
  for (let n = 1; n <= NAMES_PER_MINUTE; n++) {
    const path = letterPathAt(options.now, n, topic, paper);
    try {
      await fs.writeAtomic(path, bytes, { exclusive: true });
    } catch (error) {
      if (isFsError(error, "exists")) continue;
      throw error;
    }
    const digest = await letterDigest(bytes);
    return {
      filed: create(FiledLetterSchema, { filed: true, path, digest, check: checked.check }),
      judgment: checked.judgment,
    };
  }
  return refuse(FilingRefusal.NO_FREE_NAME, checked);
}

const DIGEST = /^urn:a4:letter:sha256:[0-9a-f]{64}$/;

/** A well-formed letter digest: `urn:a4:letter:sha256:` and 64 lowercase hexadecimal digits. */
export function isLetterDigest(digest: string): boolean {
  return DIGEST.test(digest);
}

/** Accepted with its seal intact, and readable: the only letters ever delivered. */
function deliverable(letter: ReadLetter): boolean {
  return letter.letter.state === LetterState.ACCEPTED && letter.text !== null;
}

/**
 * The letter whose postmark or current bytes have `digest`, or null. When
 * several match (the same bytes filed twice), the newest deliverable one wins,
 * and then the newest.
 */
export function findLetter(letters: readonly ReadLetter[], digest: string): ReadLetter | null {
  const matches = letters.filter((l) => l.digest === digest || l.letter.postmark?.digest === digest);
  return matches.findLast(deliverable) ?? matches.at(-1) ?? null;
}

/** What `a4 letters --latest` delivers, as a record: the letter, its text, and the letters returned since. */
export function deliverLatest(letters: readonly ReadLetter[]): LetterDelivery {
  const delivery = latestDelivery(letters);
  if (!delivery) return create(LetterDeliverySchema, {});
  return create(LetterDeliverySchema, {
    delivered: true,
    letter: delivery.letter.letter,
    text: delivery.text,
    returnedSince: delivery.returnedSince.map((l) => l.letter),
  });
}

/** The letter with `digest`: its text only when it's deliverable, otherwise its row (state, reason) alone. */
export function deliverByDigest(letters: readonly ReadLetter[], digest: string): LetterDelivery {
  const found = findLetter(letters, digest);
  if (!found) return create(LetterDeliverySchema, {});
  if (deliverable(found) && found.text !== null) {
    return create(LetterDeliverySchema, { delivered: true, letter: found.letter, text: found.text });
  }
  return create(LetterDeliverySchema, { letter: found.letter });
}

/** A title's longest length, in characters: one row of the A4 page. */
const MAX_TITLE = 80;

/** A letter's title: its first non-blank line, trimmed and cut to 80 characters (code points). Empty when it's blank. */
export function letterTitle(text: string): string {
  const line = text.split("\n").find((l) => l.trim() !== "") ?? "";
  return Array.from(line.trim()).slice(0, MAX_TITLE).join("");
}

/** The drafts waiting for a seal, and each one's judgment (for its verdict in words). */
export interface ReviewListing {
  readonly list: ReviewList;
  /** One per listed letter, in the same order. */
  readonly judgments: readonly Judgment[];
}

/**
 * The drafts waiting for a seal, oldest first, as `list_letters` returns
 * them: each with its digest, title, fit, verdict, and the accepted letter
 * before it. A draft that can't be read isn't listed: it can't be sealed.
 */
export function reviewList(letters: readonly ReadLetter[]): ReviewListing {
  const pending = [];
  const judgments: Judgment[] = [];
  for (const [i, read] of letters.entries()) {
    if (read.letter.state !== LetterState.DRAFT || read.text === null || read.digest === null) continue;
    const judgment = judgeFile(read.text, sizeOfName(read.letter.path));
    // The parent rule `sealLetter` records: the newest intact accepted letter that sorts before it.
    const previous = letters.slice(0, i).findLast((l) => l.letter.state === LetterState.ACCEPTED)?.letter
      .postmark?.digest;
    pending.push(
      create(PendingLetterSchema, {
        letter: read.letter,
        digest: read.digest,
        title: letterTitle(read.text),
        pageRows: judgment.fit.pageRows,
        overBy: judgment.fit.overBy,
        verdict: judgment.report.verdict,
        previous: previous ?? "",
      }),
    );
    judgments.push(judgment);
  }
  return { list: create(ReviewListSchema, { letters: pending }), judgments };
}

/**
 * The drafts whose current bytes have `digest`, oldest first: what a seal
 * of that digest seals, one at a time.
 */
function draftsWith(letters: readonly ReadLetter[], digest: string): ReadLetter[] {
  return letters.filter((l) => l.letter.state === LetterState.DRAFT && l.digest === digest);
}

/**
 * The letter whose current bytes have `digest`, in any state, with its text,
 * as `review_letter` shows it. When several have those bytes, the oldest
 * draft wins (the one a seal would seal), and then the newest. When only a
 * postmark has the digest, the letter changed after it was sealed: its row
 * comes back without text.
 */
export function reviewByDigest(letters: readonly ReadLetter[], digest: string): LetterReview {
  const current = draftsWith(letters, digest)[0] ?? letters.findLast((l) => l.digest === digest);
  if (current && current.text !== null) {
    return create(LetterReviewSchema, { found: true, letter: current.letter, digest, text: current.text });
  }
  const sealed = letters.findLast((l) => l.letter.postmark?.digest === digest);
  if (sealed) return create(LetterReviewSchema, { letter: sealed.letter, digest });
  return create(LetterReviewSchema, { digest });
}

export interface ReviewSealOptions {
  readonly verdict: SealVerdict;
  /** Required to return a letter; an optional note when accepting. */
  readonly reason?: string;
  /** The reviewer the mailroom was started for. */
  readonly signer: string;
  /** Epoch milliseconds: when it was sealed. */
  readonly now: number;
}

/**
 * Seal the draft whose current bytes have `digest`, as `seal_letter` does:
 * the oldest such draft, through the desk's `sealLetter`, which checks the
 * digest again against the bytes it reads as it seals. With no such draft,
 * a letter whose bytes or postmark have the digest is already sealed, and
 * otherwise no letter has those bytes now. A refusal writes nothing.
 * @throws FsError for a file system failure
 */
export async function sealByDigest(
  fs: FolderFs,
  letters: readonly ReadLetter[],
  digest: string,
  options: ReviewSealOptions,
): Promise<SealResult> {
  const refuse = (refusal: SealRefusal, path = "", overBy = 0) => create(SealResultSchema, { refusal, path, overBy });
  const draft = draftsWith(letters, digest)[0];
  if (!draft) {
    const sealed = letters.find(
      (l) => l.letter.state !== LetterState.DRAFT && (l.digest === digest || l.letter.postmark?.digest === digest),
    );
    return sealed ? refuse(SealRefusal.ALREADY_SEALED, sealed.letter.path) : refuse(SealRefusal.NO_LETTER);
  }
  const path = draft.letter.path;
  try {
    const postmark = await sealLetter(fs, path, { ...options, expectedDigest: digest });
    return create(SealResultSchema, { sealed: true, path, postmark });
  } catch (error) {
    if (error instanceof PostmarkExistsError) return refuse(SealRefusal.ALREADY_SEALED, path);
    if (!(error instanceof SealRefusedError)) throw error;
    switch (error.reason) {
      case "no-reason":
        return refuse(SealRefusal.NO_REASON, path);
      case "over-page":
        return refuse(SealRefusal.OVER_PAGE, path, error.overBy);
      case "changed":
      case "unreadable":
        // Its bytes changed, or can no longer be read, since the listing above.
        return refuse(SealRefusal.NO_LETTER);
      case "not-a-letter":
      case "blank-signer":
        // The caller's mistake, never the reviewer's: the mailroom checks its signer when it starts.
        throw error;
    }
  }
}
