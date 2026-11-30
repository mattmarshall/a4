"use client";

/**
 * The Letters demo's note: one line saying it's the demo and nothing is
 * saved, with Start over and Leave the demo. Leaving is a plain link, so the
 * visitor's own workbench loads in a fresh page.
 */

import { DEMO_COPY } from "../demo-copy";

export function DemoNote({ onStartOver }: { onStartOver: () => void }) {
  return (
    <section className="demo-note" aria-label={DEMO_COPY.label} data-print="hide">
      <span className="demo-note-text" title={DEMO_COPY.noteHint}>
        {DEMO_COPY.note}
      </span>
      <button type="button" className="btn" onClick={onStartOver} title={DEMO_COPY.startOverHint}>
        {DEMO_COPY.startOver}
      </button>
      <a className="btn" href="/" title={DEMO_COPY.leaveHint}>
        {DEMO_COPY.leave}
      </a>
    </section>
  );
}
