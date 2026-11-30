"use client";

/**
 * The Letters demo's banner: that it's a demo and nothing is saved, the four
 * steps of the loop with the ones done marked, a shortcut to the next step
 * when there is one, and Start over and Leave the demo. Leaving is a plain
 * link, so the visitor's own workbench loads in a fresh page.
 */

import { DEMO_COPY } from "../demo-copy";

export function DemoBanner({
  done,
  onPostmark,
  onNextSession,
  onStartOver,
}: {
  /** Which of the four steps are done, in order. */
  done: readonly boolean[];
  /** Open the sealed draft's postmark (step 3's shortcut). */
  onPostmark: () => void;
  /** Open Next session… (step 4's shortcut). */
  onNextSession: () => void;
  onStartOver: () => void;
}) {
  const next = done.indexOf(false);
  // Steps 1 and 2 happen on the desk (the draft and its Seal… button); 3 and 4 have shortcuts.
  let shortcut: { label: string; run: () => void } | null = null;
  if (next === 2) shortcut = { label: DEMO_COPY.showPostmark, run: onPostmark };
  if (next === 3) shortcut = { label: DEMO_COPY.showNextSession, run: onNextSession };
  return (
    <section className="demo-banner" aria-label={DEMO_COPY.label} data-print="hide">
      <p className="demo-banner-title">{DEMO_COPY.title}</p>
      <p className="demo-banner-note">{DEMO_COPY.note}</p>
      <ol className="demo-steps">
        {DEMO_COPY.steps.map((step, i) => (
          <li key={step} data-done={done[i] ? "" : undefined} aria-current={i === next ? "step" : undefined}>
            {step}
            {done[i] ? <span className="visually-hidden">, {DEMO_COPY.done}</span> : null}
          </li>
        ))}
      </ol>
      <div className="demo-banner-actions">
        {shortcut ? (
          <button type="button" className="btn btn-outline" onClick={shortcut.run}>
            {shortcut.label}
          </button>
        ) : null}
        <button type="button" className="btn" onClick={onStartOver} title={DEMO_COPY.startOverHint}>
          {DEMO_COPY.startOver}
        </button>
        <a className="btn" href="/" title={DEMO_COPY.leaveHint}>
          {DEMO_COPY.leave}
        </a>
      </div>
    </section>
  );
}
