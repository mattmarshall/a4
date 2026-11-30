import { test } from "node:test";
import assert from "node:assert/strict";
import { create } from "@bufbuild/protobuf";
import { LetterSchema, LetterState, PostmarkSchema } from "../lib/gen/a4/v1/letter_pb.js";
import { DEMO_COPY } from "./demo-copy.ts";
import {
  LETTER_VIEW_WORDS,
  letterCaption,
  letterFit,
  letterListDate,
  letterViewControls,
  NEXT_SESSION_WORDS,
  POSTMARK_WORDS,
  postmarkParent,
  sameLetterDay,
  sealedAtUtc,
  sealedLine,
  sealedNotice,
} from "./desk-copy.ts";

test("after a seal, the notice gives the verdict and the letter's label", () => {
  assert.equal(sealedNotice("accepted", "2026-11-28-0930-auth"), "Sealed: accepted “2026-11-28-0930-auth”.");
  assert.equal(sealedNotice("returned", "2026-11-28-0930-auth"), "Sealed: returned “2026-11-28-0930-auth”.");
  assert.equal(sealedNotice("accepted", null), "Sealed: accepted “the letter”.");
  assert.equal(sealedNotice("returned", null), "Sealed: returned “the letter”.");
});

test("a postmark's time reads to the minute, in UTC", () => {
  assert.equal(sealedAtUtc(Date.UTC(2026, 10, 30, 9, 30, 59)), "2026-11-30 09:30 UTC");
});

test("a postmark's parent is the earlier letter's name, or says why there's none", () => {
  const digest = `urn:a4:letter:sha256:${"a".repeat(64)}`;
  assert.equal(postmarkParent(digest, "2026-11-29-0900-rate-limits.md"), "2026-11-29-0900-rate-limits.md");
  assert.equal(postmarkParent(digest, null), "A letter that isn’t in this folder");
  assert.equal(postmarkParent("", null), "None: no letter was accepted before it");
});

test("Postmark… and Next session… say what a seal and a delivery are, without a trust score", () => {
  assert.match(POSTMARK_WORDS.meaning, /doesn’t make the letter true/);
  assert.match(NEXT_SESSION_WORDS.meaning, /a4 letters --latest/);
  assert.match(NEXT_SESSION_WORDS.none, /^Nothing would be delivered yet/);
  for (const words of [POSTMARK_WORDS, NEXT_SESSION_WORDS]) {
    for (const text of Object.values(words)) assert.doesNotMatch(text, /trust|score/i, text);
  }
});

const letter = (path: string, state: LetterState, signer = "", reason = "") =>
  create(LetterSchema, {
    path: `.agents/letters/${path}`,
    state,
    ...(signer ? { postmark: create(PostmarkSchema, { signer, reason }) } : {}),
  });

test("the letter view's captions say the state, the date, and who sealed it", () => {
  assert.equal(
    letterCaption(letter("2026-11-29-1747-rate-limits.md", LetterState.ACCEPTED, "Dana"), false),
    "Accepted · Nov 29 · Dana",
  );
  assert.equal(letterCaption(letter("2026-11-30-1747-rate-limits.md", LetterState.DRAFT), false), "Draft · Nov 30");
  assert.equal(
    letterCaption(letter("2026-11-28-1747-rate-limits.md", LetterState.BROKEN, "Dana"), false),
    "Broken seal · Nov 28",
  );
});

test("two letters on one day: each caption adds the UTC time", () => {
  const returned = letter("2026-11-30-0900-auth.md", LetterState.RETURNED, "Matt", "Missing the rollback plan");
  const draft = letter("2026-11-30-1430-auth.md", LetterState.DRAFT);
  assert.equal(sameLetterDay(returned.path, draft.path), true);
  assert.equal(letterCaption(returned, true), "Returned · Nov 30 09:00 UTC · Matt");
  assert.equal(letterCaption(draft, true), "Draft · Nov 30 14:30 UTC");
  assert.equal(sameLetterDay(".agents/letters/2026-11-29-1747-a.md", draft.path), false);
});

test("a draft's fit reads as rows used of the page's rows", () => {
  assert.equal(letterFit(28, 60), "Fits · 28 of 60 rows");
  assert.equal(letterFit(60, 60), "Fits · 60 of 60 rows");
  assert.equal(letterFit(63, 60), "3 rows over · 63 of 60 rows");
  assert.equal(letterFit(61, 60), "1 row over · 61 of 60 rows");
});

test("a sealed letter's line names its state and signer", () => {
  assert.equal(sealedLine(letter("2026-11-30-1747-x.md", LetterState.ACCEPTED, "Dana")), "Accepted by Dana");
  assert.equal(
    sealedLine(letter("2026-11-27-1747-x.md", LetterState.RETURNED, "Dana", "Missing the rollback plan")),
    "Returned by Dana: Missing the rollback plan",
  );
  assert.equal(sealedLine(letter("2026-11-28-1747-x.md", LetterState.BROKEN, "Dana")), "Broken seal");
  assert.equal(letterListDate(".agents/letters/2026-11-29-1747-x.md"), "Nov 29 17:47 UTC");
});

test("the letter view stays within 7 controls, counting the demo's note", () => {
  const note = [DEMO_COPY.startOver, DEMO_COPY.leave];
  assert.equal(letterViewControls(LetterState.DRAFT, true).length + note.length, 6);
  assert.equal(letterViewControls(LetterState.ACCEPTED, true).length + note.length, 7);
  for (const state of [
    LetterState.DRAFT,
    LetterState.ACCEPTED,
    LetterState.RETURNED,
    LetterState.BROKEN,
    LetterState.UNSPECIFIED,
  ]) {
    for (const hasBefore of [true, false]) {
      assert.ok(letterViewControls(state, hasBefore).length + note.length <= 7, `${state} ${hasBefore}`);
    }
  }
  assert.deepEqual(letterViewControls(LetterState.DRAFT, false), ["letters", "workbench", "seal"]);
});

test("the letter view's words make no trust claim", () => {
  for (const text of Object.values(LETTER_VIEW_WORDS)) assert.doesNotMatch(text, /trust|score/i, text);
});
