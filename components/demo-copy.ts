/**
 * The Letters demo in English: its banner, its steps, Start over and Leave,
 * and the ways in from the Pages panel. Plain strings, so a test can check
 * them.
 */

export const DEMO_COPY = {
  /** The banner's accessible name, and the page's title. */
  label: "Letters demo",
  title: "Letters demo: a sample repository, and nothing here is saved",
  note: "sample-service lives only in this tab. Reviewing and sealing here sends nothing and stores nothing; reload or Start over to begin again.",
  /** The loop, in order. */
  steps: [
    "Read the draft beside the last accepted letter",
    "Seal it: Accept, or Return with a reason",
    "See its postmark",
    "See what the next session receives",
  ],
  /** Said after a step, for screen readers. */
  done: "done",
  showPostmark: "Postmark…",
  showNextSession: "Next session…",
  startOver: "Start over",
  startOverHint: "Put the sample back as it was: seals, edits, and new files are discarded",
  leave: "Leave the demo",
  leaveHint: "Back to your own pages, as you left them",
  opening: "Opening the Letters demo…",
  /** In the Pages panel when no folder is open. */
  tryIt: "Try the Letters demo",
  tryItHint: "See letters reviewed, sealed, and delivered in a sample repository. Nothing is saved.",
} as const;

/** The route the demo is served at. */
export const DEMO_PATH = "/demo/letters";
