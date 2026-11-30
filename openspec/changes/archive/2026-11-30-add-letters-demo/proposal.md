# Proposal

## Why

Letters are A4's main use (the platform doc calls them the killer app), but
the hosted site doesn't show them. A visitor sees letters only after opening
a local repository that already has `.agents/letters/`, and only in Chrome or
Edge. Everyone else, which is everyone we'd send a link to, never sees a
letter, a seal, or a delivery. A demo that runs in any browser, with nothing
to install or open, is the shortest way to show what Letters does.

## What Changes

- **A Letters demo at `/demo/letters`.** The workbench opens a built-in
  sample repository, `sample-service`, with a short agent workstream on one
  task. Its four letters cover every state:
  - one Returned with a reason;
  - one whose seal is Broken, because it was edited after it was accepted;
  - one Accepted;
  - a Draft that is waiting for review.

  The draft opens at once in Compare, beside the accepted letter before it.
  The sample's seals are made by the same seal code the app uses, so every
  digest and state is real.
- **Nothing in the demo is stored.**
  - The demo's library, folder, drafts, settings, and signer's name are
    held in memory, and a reload starts it over.
  - It never reads or writes a folder on the device, and never touches the
    visitor's own library, open folder, or settings.
  - It sends nothing over the network.
- **A guide banner.** The banner says it's a demo and that nothing is saved,
  and walks the visitor through the loop:
  1. Read the draft beside the last accepted letter.
  2. Seal it: Accept or Return, under a name they type. Accepting plays the
     fold in 3D.
  3. See the postmark.
  4. See what the next session receives.

  It offers **Start over** and **Leave the demo**.
- **Two letter views, for every folder, not only the demo.**
  - A sealed letter's **Postmark…** shows its record: verdict, signer,
    reason, time, digest, and the parent letter.
  - The Letters group's **Next session…** shows exactly what
    `a4 letters --latest` would print for the folder, or says nothing would
    be delivered.

  The formatting of `--latest` moves from the CLI into the desk, so the app
  and the command can't drift.
- **Ways in.**
  - The Pages panel offers **Try the Letters demo** whenever no folder is
    open. That includes browsers without a folder picker, where it's the
    only way to see letters.
  - The `/why` page and the README link the demo.

**Out of scope:**
- An agent writing a letter live. The sample is written in advance, and
  the demo makes no model calls.
- The mailroom, MCP, or any outside review system. The public docs and the
  demo stay generic.
- More than one reviewer, or a person's seal being checked by anyone else.
- Keeping demo work: there's no save, export of the sample folder, or
  resume after a reload. Copying a page into the demo's library is allowed,
  but it's lost too.
- Demos of stacks, the context X-ray, or plugins.
- A separate mobile layout. The demo uses the workbench's existing narrow
  drawers.

## Capabilities

### New Capabilities

- `letters-demo`: the hosted Letters demo. Covers its route and entry
  points, the sample workstream, the in-memory isolation, the guide banner,
  Start over, and leaving.

### Modified Capabilities

- `letters`:
  - adds the Postmark view and the Next session view;
  - `--latest`'s text is defined once, for the app and the command;
  - the signer's name is kept only for the visit in the demo.
- `hosting`: the routes now include `/demo/letters`, and `/element`, which
  is served today but missing from the spec.

## Impact

- **New code:**
  - `lib/platform`: an in-memory platform that touches no browser storage.
  - `lib/persist/folder`: an in-memory `FolderFs` and `FolderSource`, held
    to the same contract tests as the browser and Node adapters.
  - `lib/content`: the sample workstream, and the code that seeds it.
  - `app/demo/letters/page.tsx`: the route.
  - `components/`: the demo workspace, the banner, and the Postmark and Next
    session views.
- **Changed:**
  - `components/Workbench.tsx` and `components/workspace/` gain a demo mode.
  - `components/library/FolderSection.tsx` gains the demo entry, and in the
    demo, Start over instead of Close.
  - `cli/letters.ts` takes `--latest`'s text from `lib/desk`, and its
    output doesn't change.
  - `app/why`, `README.md`, and the deploy's smoke test, which also requests
    `/demo/letters`.
- **No schema changes.** The demo writes the existing `a4.v1.Postmark`.
- **No new dependencies or network calls.** The sample is bundled with the
  app, a few kilobytes of text.
