# Proposal

## Why

The margin marks say which lines deserve a look, and a row card says why.
But the line itself stays where it was: small, tilted with the sheet, among
59 others. To read it, the person has to find it again on the page. Reviewing
a page line by line, which is what a person does before sealing a letter,
means doing that for every line.

The line focus brings the line to the person. Hovering a mark, or pressing a
key, lifts that line out of the page: square to the screen, large enough to
read, lit by the desk lamp, and visibly joined to the slot it came from. The
keys step through lines and findings in an Emacs style, so a whole page can
be reviewed without the mouse.

## What Changes

- **The line focus.**
  - Hovering a row's mark, after the pointer has rested on it briefly, lifts
    that line off the page. In 3D, the line's strip rises toward the viewer,
    turns square to the screen, and grows to a readable size. It's repainted
    sharp, catches the lamp, and casts a shadow onto its slot. Pale brass side
    faces join its edges to the slot's.
  - A short pause keeps the focus from flickering:
    - a line comes up only after the pointer rests on its mark for 200 ms;
    - while one is up, another mark takes over after 100 ms;
    - the focus drops 150 ms after the pointer leaves the marks and the
      caption.
  - In flat rendering, the same strip rises over the page in 2D, with a
    shadow and the side faces drawn flat.
  - While the strip is up, its slot on the page is drawn as a shallow hollow.
- **Focus is general.** The sheet renders a set of foci that the app hands
  it. Each focus is a run of rows, either primary or related. This change
  uses three kinds:
  - **Line:** the row in focus (primary).
  - **Related:** the line it duplicates or restates on the same sheet, or in
    Compare the matching line on the other sheet. It rises lower and
    smaller beside the primary strip.
  - **Block:** the run of lines around the caret, between blank lines.
- **Keys, in an Emacs style.**
  - **Ctrl+.** brings the caret's line into focus, or leaves it.
  - While a line is in focus:
    - **M-n / M-p** (Alt+N, Alt+P) move to the next or previous line with
      text.
    - **M-g n / M-g p** jump to the next or previous line with a finding.
    - **M-h** widens the focus to the caret's block.
    - **C-g or Esc** leaves.
  - The Alt keys act only while a line is in focus, so typing characters
    such as ñ and © still works the rest of the time.
  - While a line is in focus by keys, the focus follows the caret, so moving
    the caret by any means moves the focus.
- **The caption.** The row card becomes the strip's caption, on the side of
  the strip away from its slot, with its readings, findings, and actions.
- **Pressing the strip** puts the caret in the focused line at that column,
  rather than in a row hidden beneath the strip.
- **The `<a4-sheet>` element** gains `setFoci(text, foci)`, `clearFoci()`,
  `stripBounds()`, and an `a4-strip` event giving the primary strip's
  bounds when it settles. These names keep clear of the element's keyboard
  focus and its existing `a4-focus` event.

## Out of scope

- Column focus. The focus model leaves room for a column axis, but no
  column focus is rendered or bound to a key in this change.
- Foci across more than the two sheets in Compare.
- Editing inside the strip beyond placing the caret. Typing edits the line
  through the page's text input as it does now, and the strip repaints.
- Touch gestures to bring up a focus.
- Changing the margin stacks, their readings, or the marks' glyphs.
- Any network request: the focus is drawn from what the device has already
  computed.

## Capabilities

### New Capabilities

- `line-focus`: bringing lines of a sheet into focus. Covers the lifted strip
  in 3D and flat, the hover pause, related and block foci, the keys and the
  caret, the caption, pressing the strip, and the motion.

### Modified Capabilities

- `a4-sheet-element`: adds foci (`setFoci`, `clearFoci`, `stripBounds`) and
  the `a4-strip` event.
- `margin-marks`: row cards open after the hover pause and become the focused
  line's caption. Ctrl+. focuses the caret's line. The line's stack preview
  follows the focus. Hidden markers bring up no focus from hovering, though
  the keys still do.

## Impact

- **Renderer:** `lib/render/paper/` gains a focus pass that draws the strips,
  their side faces, and their shadows, with a strip texture painted per
  focus. `lib/render/paint/` gains a strip painter and a slot layer.
- **Element:** `lib/render/element/` gains the foci API, a flat focus layer,
  hit testing for the strip, and the `a4-strip` event. Its contract and the
  generated JSX types change.
- **Workbench:** a new `useLineFocus` hook takes over row cards from
  `useMarginMarks`. `useShortcuts` gains the focus keys, and `MarginCards`
  places the caption from the strip's bounds.
- **Docs and checks:** the README's margin docs and element docs, a
  screenshot view, and the bundle guard's budget.
- No new dependencies and no new network requests.
