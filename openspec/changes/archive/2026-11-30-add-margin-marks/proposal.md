# Proposal

## Why

The right margin's marks are an ink gauge: one gray bar per row, as long as
the row's ink. They say how full each row is and nothing else. Everything A4
knows about a line lives elsewhere:
- its kind, its syntax, its repeated words, and its tokens, behind five lens
  tabs in the top bar;
- the findings and the semantic summary, in the Inspector;
- changes, in the letter view's Show changes.

The margin is the most efficient place to show that knowledge: one small
mark per row, read at a glance, beside the line it describes. Asking a mark
should tell you the rest. Moving the lens choice to the page also takes six
buttons out of the top bar.

## What Changes

- **Informative row marks.**
  - A mark's length always shows how full its row is.
  - Its color shows one channel, chosen by the margin stack:
    - **Shape:** the line's kind.
    - **Cost:** characters per token.
    - **Repetition:** words used too often, and lines close in meaning.
    - **Changes:** lines that differ from the letter before, or from the
      other sheet in Compare.
  - A lozenge marks a finding on that row, such as a line that restates
    another, a duplicate line, or a row nearly full.
- **Row cards.**
  - Hovering a mark, or a keyboard command on the caret's row, opens a card
    about that line: the stack's reading first, then the other stacks', then
    the findings.
  - Its actions: go to the row a line restates, mark a repeated word across
    the page, or show the stack on the whole page.
  - While a card is open, its line previews the stack's styling.
- **A page mark** in the top margin summarizes the page: rows used, tokens,
  the verdict, changed lines, and rows with findings.
- **Markers: Shown, Muted, or Hidden.** Muted draws the marks in gray at low
  contrast. Hidden removes the marks and their cards, and keeps the page mark.
- **The margin reel replaces the top bar's lens tabs.**
  - A native select, "Margin shows", is the control, and the accessible
    fallback.
  - A reel mirrors it: an endless cylinder rolling front to back behind a
    window, with the stack names around it and a knurled knob on one end.
  - It's rendered photorealistically in WebGPU, under the same desk lamp as
    the 3D sheet, and loaded on first use.
- **"Show on the page"** applies the stack's lens to the page:
  - Shape shows Structure;
  - Cost shows Tokens;
  - Repetition shows Repetition;
  - Changes washes the changed lines.

  Installed plugins' planes stay available from the Models panel.
- **An art deco desk style**, written down as its own spec and applied to
  everything this change draws:
  - brass, black lacquer, and ivory, with a jewel-tone palette for data;
  - stepped bezels and double brass rules;
  - lozenge and chevron ornament;
  - engraved geometric capitals in a self-hosted face;
  - mechanical motion that snaps, and none under reduced motion.
- **The sheet element** gains:
  - `setMarks()`, for each row's color and finding;
  - a `marks` attribute: shown, muted, or hidden;
  - an `a4-mark` event, when the pointer reaches a row's mark or the page
    mark, in both renderings;
  - a `lens-row` attribute, to preview a lens on one row;
  - `setHighlights()`, to mark a word across the page under any lens.

## Capabilities

### New Capabilities
- `margin-marks`: the row marks and their channels, the stacks, findings,
  row cards and their actions, the page mark, Markers (shown, muted, or
  hidden), and showing a stack on the page.
- `margin-reel`: the stack select, and the reel that mirrors it: its shape,
  how it turns, how it's rendered, its fallback, and where it sits.
- `desk-style`: the art deco language for objects on A4's desk: its palette
  tokens, ornament, type, light, and motion.

### Modified Capabilities
- `visual-lenses`:
  - the workbench chooses a lens through the margin stack, not five lens
    tabs;
  - the margin ink gauge becomes the row marks.
- `a4-sheet-element`: the `marks` and `lens-row` attributes, row marks
  (`setMarks`), `a4-mark` events, and highlights (`setHighlights`).
- `workspace-layout`:
  - the top bar no longer holds the lens choice;
  - the lens legend shows while a stack is shown on the page.
- `letter-view`: marks in the letter view, muted and in the Changes stack
  when a letter is before the opened one, with no reel.

## Impact

- **Rendering:**
  - `lib/render/paint/rules.ts`: the ink gauge becomes the row marks and the
    page mark.
  - `lib/render/element/` (`contract.ts`, `a4-sheet.ts`, `flat-view.ts`,
    `paper-view.ts`): marks, the `marks` attribute, and mark hit-testing
    through the existing 3D pick.
- **Analysis:** a new pure row readout in `lib/analysis` (fill, kind, tokens,
  repeated terms, duplicates). `lib/desk/changes.ts` supplies Changes.
- **Models:** the semantic repetition plugin's findings map to rows. No
  model contract changes.
- **A new reel renderer** under `lib/render/reel/`, with WebGPU, a 2D
  fallback, and art deco materials, loaded on first use. It's added to
  `scripts/check-bundle.ts`.
- **App:**
  - `components/workbench/Topbar.tsx` loses the lens tabs;
  - new `MarginReel`, `RowCard`, and `PageCard` components;
  - the Workbench wires the readout, the cards, and the settings;
  - the letter view shows muted marks.
- **Settings:** new `marginStack`, `markers`, and `stackOnPage` settings. The
  old `lens` setting is read once to choose the first stack.
- **Style:** `PALETTE.deco`, written to CSS as `--a4-deco-*`, and a
  self-hosted display face through `next/font`.
- **Docs:** the README's Lenses, Letters, and sheet element sections.
- **Dependencies:** none new.

## Out of scope

- Restyling the rest of the workbench (the top bar, panels, dialogs, and
  menus) in art deco. The `desk-style` spec makes that a later change.
- Slimming the Inspector. Its sections stay; the row cards and the page mark
  add a faster path to the same facts.
- A column strip in the top margin, and marks for columns.
- Rendering marks with a model directly, and new model plugins. Models
  supply numbers per line; the painter draws them.
- Sound for the reel.
- The `<a4-sheet>` element's own users outside the app. They get `setMarks`
  and the attribute, but no reel or cards.
