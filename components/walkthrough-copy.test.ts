import { test } from "node:test";
import assert from "node:assert/strict";
import { GUIDE_STEPS, GUIDE_TASKS, INTRO_CARDS, WALKTHROUGH_WORDS } from "./walkthrough-copy.ts";

/** Words that may be capitalized after a sentence's first: names, and the buttons the copy names. */
const NAMES = new Set(["A4", "A8", "I've", "Ctrl+.", "Show", "Seal…", "Postmark…", "Next", "Workbench", "Start"]);

const words = (text: string) => text.split(/\s+/).filter(Boolean);

/** Sentence case: within each sentence, only the first word or a name starts with a capital. */
function assertSentenceCase(text: string) {
  for (const sentence of text.split(/(?<=[.!?…·])\s+/)) {
    for (const word of words(sentence).slice(1)) {
      const bare = word.replace(/[,:;.!?"“”]+$/, "");
      if (/^[A-Z]/.test(bare)) assert.ok(NAMES.has(bare) || NAMES.has(word), `"${bare}" is capitalized in "${text}"`);
    }
  }
}

const allStrings = [
  ...INTRO_CARDS.flatMap((c) => [c.label, c.title, c.body]),
  ...GUIDE_STEPS.flatMap((s) => [s.title, s.body, ...(s.button ? [s.button] : [])]),
  WALKTHROUGH_WORDS.deck,
  WALKTHROUGH_WORDS.next,
  WALKTHROUGH_WORDS.back,
  WALKTHROUGH_WORDS.start,
  WALKTHROUGH_WORDS.skip,
  WALKTHROUGH_WORDS.guide,
  WALKTHROUGH_WORDS.hide,
  WALKTHROUGH_WORDS.hideHint,
  WALKTHROUGH_WORDS.tabHint,
  ...GUIDE_STEPS.map((_, step) => WALKTHROUGH_WORDS.tab(step)),
];

test("the introduction is six cards, in the spec's order", () => {
  assert.deepEqual(
    INTRO_CARDS.map((c) => c.title),
    [
      "One page of context",
      "Every session ends with a letter",
      "A person reads, then seals",
      "The next session starts here",
      "sample-service",
      "Review today's draft",
    ],
  );
});

test("each card's text, title and body, is at most 30 words", () => {
  for (const card of INTRO_CARDS) {
    const count = words(card.title).length + words(card.body).length;
    assert.ok(count <= 30, `"${card.title}" has ${count} words`);
  }
  for (const step of GUIDE_STEPS) {
    const count = words(step.title).length + words(step.body).length;
    assert.ok(count <= 30, `"${step.title}" has ${count} words`);
  }
});

test("every string is in sentence case", () => {
  for (const text of allStrings) assertSentenceCase(text);
});

test("the walkthrough makes no claim about a letter's truth, trust, or score", () => {
  for (const text of allStrings) assert.doesNotMatch(text, /truth|\btrue\b|trust|score|verified/i, text);
});

test("the seal card says a person read and decided, and nothing more", () => {
  const seal = INTRO_CARDS[2];
  assert.ok(seal);
  assert.match(seal.body, /read it and decided/);
});

test("the guide's steps, with I've read it first and Replay intro last", () => {
  assert.deepEqual(
    GUIDE_STEPS.map((s) => s.title),
    ["Read the draft", "See what changed", "Seal it", "Read the postmark", "Meet the next session", "That's the loop"],
  );
  assert.equal(GUIDE_STEPS[0]?.button, "I've read it");
  assert.equal(GUIDE_STEPS.at(-1)?.button, "Replay intro");
  assert.equal(GUIDE_STEPS.filter((s) => s.button).length, 2, "the other steps light a letter-view button instead");
});

test("the folded guide names its step", () => {
  assert.equal(GUIDE_TASKS, 5);
  assert.equal(WALKTHROUGH_WORDS.tab(1), "Guide · 2 of 5");
  assert.equal(WALKTHROUGH_WORDS.tab(5), "Guide · That's the loop");
  assert.equal(WALKTHROUGH_WORDS.position(2, 6), "2 of 6");
});
