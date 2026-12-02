# Proposal

## Why

The Letters demo opens straight onto two letters and a few buttons, with no
explanation. A visitor who doesn't already know A4 can't tell what a letter
is, why it gets sealed, or what they're supposed to do. The demo's spec even
rules out listing steps. The demo should teach the idea in a minute and then
walk the visitor through one review, without covering the letters they're
reading.

## What Changes

- **An introduction on six A8 cards.**
  - When the demo opens, the desk dims under a deck of six A8 cards: A4 as
    one page of context, letters, the seal, delivery to the next session,
    the sample-service repository, and "Your turn".
  - **Next** and **Back**, the arrow keys, and Enter move through the
    deck, and each card is dealt aside or taken back.
  - **Skip the introduction**, or Esc, goes straight to the desk, and so
    does **Start** on the last card.
  - The deck is a modal dialog: until it closes, nothing behind it takes the
    pointer or the keys.
- **A guide card for the review.**
  - After the deck, one card stays docked at the desk's bottom-left, clear
    of the sheets. It names the next step and lights the button to press:
    1. Read the draft, with the line focus;
    2. Show changes;
    3. Seal…;
    4. Postmark…;
    5. Next session….

    It then ends on "That's the loop".
  - The guide moves on when the visitor does the step. Doing a later step
    counts the earlier ones as done.
  - It can be hidden down to a small tab, and it shows only in the letter
    view.
  - Where the desk has no room beside the sheets, it shows as the tab.
  - Its last card offers **Replay intro**.
- **Memory only.** The introduction shows on every visit, since the demo
  stores nothing. Start over doesn't show it again; it puts the guide back on
  its first step.
- **The letter view's control budget** leaves out the walkthrough's own
  cards. The visible controls stay within 7, as before.
- **The demo's note** still lists no steps. The guide does that.

## Out of scope

- A walkthrough outside the Letters demo: the workbench at `/`, the element
  demo, and folders.
- Remembering across visits that the introduction was seen. The demo stores
  nothing.
- Pointing at controls that aren't in the letter view, such as the
  workbench's menus.
- Narration, video, or animation beyond dealing the cards.
- Changing the sample letters, sealing, or the dialogs the guide points at.
- Any network request. The walkthrough is part of the demo's page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `letters-demo`:
  - adds the introduction, the guide, and the walkthrough's words;
  - Start over keeps the introduction closed and restarts the guide;
  - the demo's note is reworded to say the guide, not the note, lists the
    steps.
- `letter-view`: the control budget leaves out the demo's walkthrough cards.
- `a4-sheet-element`: adds Page bounds, `pageBounds()`, the page's box on
  screen. In 3D, a sheet's element fills its column while the paper is drawn
  smaller inside it, so the guide needs the paper's own box to find room
  beside it.

## Impact

- **Workbench:** for the demo only, new `IntroDeck` and `DemoGuide`
  components, and a pure guide model with tests. `LetterLine` gains a prop
  that lights one of its buttons. The Workbench tracks the guide's signals:
  - Show changes turned on;
  - the draft sealed;
  - Postmark… opened;
  - Next session… opened.
- **Element:** `<a4-sheet>` gains `pageBounds()`, with a pure projection
  helper in the camera module and tests. Its contract, the `A4Sheet`
  handle, and the README's element docs list it.
- **Demo workspace:** an in-memory flag for "the introduction was seen", kept
  across Start over and lost on reload.
- **Copy:** a new `walkthrough-copy.ts` with tests, held to the same rule as
  the demo's words: no claims about a letter's truth or trust.
- **Docs:** the README's Letters demo section.
- No new dependencies, no stored data, and no network requests.
