# Proposal

## Why

Reviewing a letter happens in the full workbench, which shows about a hundred
things at once:
- six lenses, Single and Compare, zoom, three menus, and the Inspector;
- the Pages panel, slot pickers, save status, and token counts;
- in the demo, a four-step banner on top of all that.

Someone reviewing a letter needs the draft, the letter before it, and a way to
seal it. The benchmark is a writing desk: the letter being answered, the draft,
and a few tools. A reviewer also can't tell from "A" and "B" which sheet is
which.

The demo has a smaller problem too. The top bar's A4 mark is a client-side
link, so the framework prefetches `/` a few seconds after the demo loads. That
breaks the rule that A4 sends no request once the demo has loaded. Clicking it
also leaves the demo without a full page load, which the demo's design rules
out.

## What Changes

- **A letter view.** Opening a letter shows just the letters, flat and facing
  the reader:
  - the opened letter, with the letter before it beside it;
  - a caption over each in words, such as "Accepted · Nov 29 · Dana" or
    "Draft · Nov 30", in place of A and B.
- **One line under the opened letter.**
  - For a draft: whether it fits (rows used of the page's rows), **Show
    changes**, and **Seal…**.
  - For a sealed letter: its state and signer, **Postmark…**, and **Next
    session…**.
- **Show changes** marks the rows of the opened letter that differ from the
  letter before it. It's computed on the device and off by default.
- **Letters** opens a list of the folder's letters, newest first. It's closed
  by default, and choosing a letter opens it in the letter view.
- **Workbench** returns to the full workbench, with the same two letters in A
  and B. Opening a letter again returns to the letter view, and a reload keeps
  whichever view was showing.
- **A visual budget.** The letter view shows no menu, lens, zoom, panel, token
  count, or save status. Besides the sheets and their captions, it shows at
  most 7 controls, about as many objects as on a writing desk.
- **The demo:**
  - It opens in the letter view.
  - A one-line note ("Letters demo · nothing is saved", with Start over and
    Leave the demo) replaces the four-step banner.
  - Every link out of the demo (the A4 mark, and Help's links) loads the page
    in full and is never prefetched, so A4 makes no request after the demo
    loads.

## Capabilities

### New Capabilities
- `letter-view`: the quiet view for reading and sealing a letter: what it
  shows and hides, its captions and single line of controls, Show changes, the
  Letters list, the way back to the workbench, and its control budget.

### Modified Capabilities
- `letters`: opening a letter from the Letters group opens the letter view,
  with the letter before it beside it, instead of Compare.
- `letters-demo`:
  - the demo opens in the letter view;
  - a one-line note replaces the guide banner and its steps;
  - Start over moves from the banner to the note;
  - links out of the demo load the page in full and are never prefetched.

## Impact

- **Code:**
  - `components/Workbench.tsx`: the letter view, entered from `openLetter`.
  - A new `components/LetterView.tsx` for its captions, line, and Letters list.
  - `components/workbench/useLayout.ts`, and a new `letterView` setting in
    `lib/persist/settings.ts`.
  - `components/workbench/SheetStage.tsx`: word captions, and the camera
    straight on.
  - `components/workbench/Topbar.tsx` and `components/workbench/menus.tsx`:
    plain anchors in the demo.
  - `components/workbench/DemoBanner.tsx` becomes a one-line note, and
    `components/demo-copy.ts` and `components/desk-copy.ts` get the new copy.
  - `lib/desk`: a pure changed-rows function and its tests.
- **Docs:** the README's Letters and Letters demo sections.
- **Dependencies:** no new ones. The view is part of the workbench, so the
  bundle check is unchanged.

## Out of scope

- The full workbench's own controls: the top bar, menus, Inspector, and
  lenses. Only the demo's links change.
- Sealing, postmarks, delivery, the `a4 letters` command, and the mailroom.
- Showing changes within a line, or editing the letter before.
- Opening pages or context files that aren't letters in the letter view.
- A layout for phones beyond the existing fit-to-window behavior.
- The 3D or Flat setting. The letter view only sets the camera straight on.
