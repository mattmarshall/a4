/**
 * Seed the Letters demo's sample repository into a memory folder: name the
 * four letters from the visit's time, write them, and seal them through the
 * desk, as a person sealing them in A4 would, so every digest, parent, and
 * state is real. Then append a line to the second letter, as an outside edit
 * would, which breaks its seal.
 */

import {
  DEMO_AGENTS,
  DEMO_LETTERS,
  DEMO_RETURN_REASON,
  DEMO_SIGNER,
  DEMO_TAMPER,
  DEMO_TOPIC,
} from "../content/letters-demo.ts";
import { letterPathAt, sealLetter } from "../desk/index.ts";
import { type MemoryFolder, memoryFolderFs } from "../persist/folder/fs-memory.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** A seal is dated this long after its letter's name. */
const SEALED_AFTER = 30 * MINUTE;
/** The outside edit that breaks the second letter's seal comes this long after its seal. */
const EDITED_AFTER = 5 * HOUR;

/** The sample's letters, by role. */
export interface DemoLetters {
  /** Returned with a reason. */
  readonly returned: string;
  /** Accepted, then edited by someone else: its seal is broken. */
  readonly broken: string;
  /** Accepted: what the next session receives until the draft is sealed. */
  readonly accepted: string;
  /** Waiting for review. */
  readonly draft: string;
}

/** The UTC date of `at`, as the Handoff form's header writes it: 2026-12-01. */
function isoDate(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/**
 * Seed `folder` for a visit at `visit` (epoch milliseconds): the newest letter
 * is named for 1 hour before the visit, to the minute, and each earlier one 1
 * day before the next. Returns the letters' paths.
 */
export async function seedLettersDemo(folder: MemoryFolder, visit: number): Promise<DemoLetters> {
  const newest = Math.floor(visit / MINUTE) * MINUTE - HOUR;
  const times = DEMO_LETTERS.map((_, i) => newest - (DEMO_LETTERS.length - 1 - i) * DAY);
  const paths = times.map((at) => letterPathAt(at, 1, DEMO_TOPIC));
  const [returned = "", broken = "", accepted = "", draft = ""] = paths;
  const texts = DEMO_LETTERS.map((text, i) => text.replaceAll("{date}", isoDate(times[i] ?? newest)));

  folder.put("AGENTS.md", DEMO_AGENTS, newest - 4 * DAY);
  paths.forEach((path, i) => {
    folder.put(path, texts[i] ?? "", times[i]);
  });

  const fs = memoryFolderFs(folder);
  const at = (i: number) => (times[i] ?? newest) + SEALED_AFTER;
  await sealLetter(fs, returned, { verdict: "returned", reason: DEMO_RETURN_REASON, signer: DEMO_SIGNER, now: at(0) });
  await sealLetter(fs, broken, { verdict: "accepted", signer: DEMO_SIGNER, now: at(1) });
  // Sealed while the second letter's seal was intact, so its parent is that letter.
  await sealLetter(fs, accepted, { verdict: "accepted", signer: DEMO_SIGNER, now: at(2) });
  folder.put(broken, `${texts[1] ?? ""}${DEMO_TAMPER}`, at(1) + EDITED_AFTER);
  return { returned, broken, accepted, draft };
}
