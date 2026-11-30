import { test } from "node:test";
import assert from "node:assert/strict";
import { NEXT_SESSION_WORDS, POSTMARK_WORDS, postmarkParent, sealedAtUtc, sealedNotice } from "./desk-copy.ts";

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
