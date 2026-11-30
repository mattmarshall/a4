/**
 * The Letters demo in English: its one-line note, Start over and Leave, and
 * the ways in from the Pages panel. Plain strings, so a test can check them.
 */

export const DEMO_COPY = {
  /** The note's accessible name, and the page's title. */
  label: "Letters demo",
  /** The note, on one line above the sheets. */
  note: "Letters demo · nothing is saved",
  noteHint:
    "sample-service lives only in this tab. Reviewing and sealing here sends nothing and stores nothing; reload or Start over to begin again.",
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
