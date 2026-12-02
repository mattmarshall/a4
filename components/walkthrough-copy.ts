/**
 * The Letters demo's walkthrough in English (letters-demo spec): the six
 * cards of the introduction, the guide's steps, and their buttons. Plain
 * strings, so a test can hold them to the demo's rules: sentence case, at
 * most 30 words a card, and no claim about a letter's truth or trust.
 */

/** One card of the introduction: an engraved label, a title, and a body. */
export interface IntroCard {
  readonly label: string;
  readonly title: string;
  readonly body: string;
}

export const INTRO_CARDS: readonly IntroCard[] = [
  {
    label: "A4",
    title: "One page of context",
    body: "A4 is the page an agent works from: 80 columns by 60 rows, about a thousand tokens. A person can read it in two minutes.",
  },
  {
    label: "Letters",
    title: "Every session ends with a letter",
    body: "At the end of a session, the agent writes one page: where things stand, what changed, and what's next.",
  },
  {
    label: "The seal",
    title: "A person reads, then seals",
    body: "You accept the letter, or return it with a reason. A seal records that someone read it and decided, nothing more.",
  },
  {
    label: "Delivery",
    title: "The next session starts here",
    body: "Only accepted letters are delivered. The next session begins from the newest one.",
  },
  {
    label: "This demo",
    title: "sample-service",
    body: "Four letters on one task: returned, a broken seal, accepted, and today's draft. Nothing here is saved or sent.",
  },
  {
    label: "Your turn",
    title: "Review today's draft",
    body: "It's open beside the letter accepted the day before. A guide card will light each step as you go.",
  },
];

/** One step of the guide; `button` is the guide's own button for it, if it has one. */
export interface GuideStepCopy {
  readonly title: string;
  readonly body: string;
  readonly button: string | null;
}

/** In order: the step's index is what `guideStep` returns (demo-guide.ts). */
export const GUIDE_STEPS: readonly GuideStepCopy[] = [
  {
    title: "Read the draft",
    body: "Slow down on a mark at the draft's right edge, or press Ctrl+. on a line, to read it large.",
    button: "I've read it",
  },
  {
    title: "See what changed",
    body: "Choose Show changes to mark each line that differs from the accepted letter.",
    button: null,
  },
  {
    title: "Seal it",
    body: "Choose Seal… and accept the draft, or return it with a reason.",
    button: null,
  },
  {
    title: "Read the postmark",
    body: "Postmark… shows what your seal recorded: the digest, your verdict, and when.",
    button: null,
  },
  {
    title: "Meet the next session",
    body: "Next session… shows what the next agent receives.",
    button: null,
  },
  {
    title: "That's the loop",
    body: "Start over to try returning a letter, or open the Workbench to write your own.",
    button: "Replay intro",
  },
];

/** The steps the visitor does, which the guide counts: all but the last card. */
export const GUIDE_TASKS = GUIDE_STEPS.length - 1;

export const WALKTHROUGH_WORDS = {
  /** The deck's accessible name. */
  deck: "Letters demo introduction",
  next: "Next",
  back: "Back",
  start: "Start",
  skip: "Skip the introduction",
  /** "2 of 6", under the deck. */
  position: (card: number, cards: number) => `${card} of ${cards}`,
  /** The guide card's label and accessible name. */
  guide: "Guide",
  hide: "Hide",
  hideHint: "Fold the guide into a tab",
  /** The folded guide: "Guide · 2 of 5", or "Guide · That's the loop" on the last card. */
  tab: (step: number) =>
    step < GUIDE_TASKS ? `Guide · ${step + 1} of ${GUIDE_TASKS}` : `Guide · ${GUIDE_STEPS[GUIDE_TASKS]?.title ?? ""}`,
  tabHint: "Open the guide",
} as const;
