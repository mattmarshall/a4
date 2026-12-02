# Proposal

## Why

The line focus that shipped in `add-line-focus` works, but it doesn't feel
smooth. Each time the focus moves to another row, one strip sinks, another
rises, a texture is repainted, and the caption jumps to a new place. A fixed
200 ms pause can't tell a deliberate rest from a pass over the marks, so
lines come up when the person didn't mean it and lag when they did. There
can be several strips on the desk at once, and the caption card covers the
very text the person is trying to read.

This change replaces the strips with a single lens. The text scrolls through
the lens instead of popping in and out. The lens comes up when the pointer
slows on a mark, not after a fixed wait. Nothing is drawn over the text it
shows.

## What Changes

- **One lens per scene.**
  - The line in focus is shown large in a lens. The lens is a fixed band,
    centered in the part of the desk the window shows, and as wide as the
    desk less 16 px on each side.
  - Every column of the page fits in the lens at one cell size, whatever the
    line's length.
  - The lens shows three lines: the focused line, sharp, between the line
    above and the line below. Each neighbor is blurred 2.6 px and faded 32%
    for each row it is from the center.
  - When the focus moves, the text scrolls through the lens; the lens itself
    doesn't move.
  - At most one line is in focus in the whole scene, including across both
    sheets in Compare.
- **The shade.**
  - While a line is in focus, the rest of the scene darkens: the focused
    page's other rows, every other sheet, and the desk.
  - The focused line's slot on its page stays lit, and it glides with the
    scroll, which shows where the line is.
  - In 3D, the paper shader draws the shade in the paper's own coordinates,
    so it follows the sheet's tilt, turn, and curl. In flat rendering, a
    layer over the page draws it.
- **Reading the pointer's intent.**
  - A line comes up once the pointer is moving slower than 0.35 px/ms and has
    stayed that slow for 70 ms on a mark with text. A fast pass over the
    marks brings nothing up.
  - The hovered mark thickens at once, before any line comes up.
  - Once a line is up, every mark the pointer moves to takes the focus at
    once. Within a row, the pointer has to move 22% of a row height past
    its edge before the focus changes, so the focus doesn't flicker at the
    edge between two rows.
  - The focus drops 240 ms after the pointer leaves both the marks and the
    lens. For 700 ms after that, the next mark comes up at once.
- **Scrolling in the lens.**
  - A trackpad moves the text one line per line height of travel. When the
    scrolling stops, the text settles on a line with text.
  - Each notch of a mouse wheel steps one line.
  - At the first and last lines, the text pulls back with resistance.
  - Scrolling moves the focus but not the caret.
- **The lens's readout.** The row card's content moves into a rail inside
  the lens, under its lines: the row and columns used, the stack's reading,
  the line's findings, and the actions (Go to row N, Mark "term", Show on the
  page). Findings also stay marked on the words themselves. No card opens
  over the page.
- **Pressing a line in the lens** puts the caret in that line, including a
  blurred neighbor's line.
- **Keys.**
  - These are unchanged: Ctrl+. toggles the focus; Alt+N and Alt+P step
    between lines; Alt+G then N or P jumps between findings; Esc or Ctrl+G
    leaves.
  - While the keys hold the focus, it follows the caret.
  - Alt+H (block focus) is removed, since the focus is now one line.
- **Removed.**
  - Related strips: the line a focused line duplicates or restates, and the
    matching line in Compare.
  - Block focus.
  - The strip's placement above or below its slot, its brass side faces, and
    the shadow it cast onto its slot.
  - The slot drawn as a hollow.
  - The caption card.
- **BREAKING (`<a4-sheet>` element):**
  - `setFoci()`, `clearFoci()`, `stripBounds()`, and the `a4-strip` event
    are removed.
  - They're replaced by `setSpotlight(text, { row, amount })` and
    `clearSpotlight()`, which shade the page around one row.
  - A new `paintRows(canvas, first, last, cellPx)` paints rows with the
    sheet's own painter.
  - A new `a4-paint` event fires when what the rows paint changes.

## Out of scope

- The page card. It still opens left of the page mark, over the top of the
  page's text. Moving it is an open question in the design.
- Block focus and column focus.
- Blurring each pixel by its own distance from the center. Each row is
  blurred as a whole, by its distance from the center, which updates as it
  scrolls.
- Touch gestures to bring up the focus.
- Changing the margin stacks, their readings, or the marks' glyphs.
- Any network request: the lens is drawn from what the device has already
  computed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `line-focus`: the lens replaces the lifted strips:
  - one focus in the scene;
  - the shade;
  - reading the pointer's intent, replacing the hover pause;
  - scrolling in the lens;
  - the lens's readout, replacing the caption;
  - pressing the lens;
  - new motion numbers.
  Related lines, block focus, and the strip's placement and side faces are
  removed.
- `a4-sheet-element`: removes Foci and Strip events. Adds Spotlight and
  Painting rows, the latter with the `a4-paint` event.
- `margin-marks`: a row's readout in the lens replaces its card, and the
  readout's actions replace the card's actions. The line previews its stack
  in the lens. Markers are reworded for the lens.
- `letter-view`: Marks in the letter view offers the lens and its readouts,
  where it offered row cards.
- `desk-style`: Ornament is restated as Ornament on desk objects and cards,
  with the page card as its scenario, since its old scenario opened a row
  card.

## Impact

- **Removed code:**
  - `lib/render/focus/`, which holds the strip layout, the lifts, the scene
    math, and their tests;
  - `lib/render/element/strips.ts` and `flat-focus.ts`, with their tests;
  - the renderer's focus pass and `FOCUS_WGSL`;
  - the slot layer and the hollow colors;
  - `RowCard` in `MarginCards`;
  - the hover pause, the related and matched rows, and the block helpers in
    `components/workbench/line-focus.ts`.
- **Renderer:**
  - The paper shader gains the shade.
  - In the uniform block, a `shade` vector takes the place of `brass`, at the
    same offset.
- **Element:** the spotlight API, the row painter, the `a4-paint` event, and
  a shade layer in flat rendering. Its contract and the generated JSX types
  change.
- **Workbench:**
  - A new `FocusLens` component on the desk.
  - `useLineFocus` is rebuilt around the intent model and scrolling.
  - `useShortcuts` drops block focus.
  - `SheetStage` and `A4Sheet` drop the foci props.
- **Motion:** `lib/render/motion/spring.ts` gains a critically damped
  response option.
- **Docs and checks:** the README's line focus and element docs, the
  line-focus screenshot view, and the bundle guard.
- No new dependencies and no new network requests.
