# Design

## Context

See proposal.md for why. What shapes the approach:

- **The Workbench owns the layout.**
  - `useLayout` holds Single or Compare, the side panels, focus mode, the pose
    panel, and zoom. Mode and panels are settings; focus lasts for the visit.
  - Focus mode already hides the top bar, the Pages panel, the Inspector, and
    the desk tools, leaving the stage. The letter view is that idea with
    letter tools.
- **The stage is `SheetStage`.**
  - In Compare, it draws a caption per sheet: the slot letter, a slot picker,
    save status, and the verdict and tokens.
  - Under the sheets, its desk tools show the active letter's Seal… or sealed
    chip and Postmark…, plus Fold and Pose… in 3D.
  - Camera state (tilt, turn, light) is local to the stage, and starts at the
    element's defaults (tilt 32°, turn 0°).
- **Opening a letter** is the Workbench's `openLetter`. It puts the previous
  letter in A and the opened one in B, in Compare. For the first letter, it
  opens in the active slot without changing the mode.
- **Letters** come from `lib.folder.letters` (`a4.v1.Letter`): path, state,
  postmark (with signer), rows used, and paper. The Letters group's labels
  are `LETTER_STATE_LABEL` in `components/desk-copy.ts`.
- **Model lenses paint planes.** An `A4Plane` is one value in [0, 1] per
  cell. `lens="model:<name>"` shows it as a single-hue wash whose alpha
  follows the value (`heatFill`). `layoutRows` in `lib/page` maps text to
  visual rows, and marks the rows that continue a wrapped line.
- **The demo** gives the Workbench its session as a prop. Its four-step banner
  is `DemoBanner`, fed by `demoSeen`. Settings in the demo live in the memory
  platform, so they never reach the visitor's browser.
- **Links:** the top bar's A4 mark and the Help menu's two items are
  `next/link`. vinext prefetches a visible `Link`, and follows it client-side.

## Goals / Non-Goals

**Goals:**
- Build the letter view from the Workbench's existing parts (slots, stage,
  seal, postmark, and next-session dialogs), so sealing works exactly as it
  does in the workbench.
- Keep every number on screen except rows used out of the letter view.
- Remove the demo's step tracking, rather than hide it.

**Non-Goals:**
- A separate route or component tree for letters.
- Changing what Compare, focus mode, or the top bar do in the workbench.
- A word-level diff.

## Decisions

**1. A view over the same slots, not a new page.**
The letter view is a state of the Workbench: Compare (or Single for a first
letter) with the panels, top bar, and desk tools not rendered. The slots, the
analysis, the seal flow, and autosave run unchanged underneath. So choosing
**Workbench** is only a re-render, with both letters already in A and B.
- *Alternative: a `/letters` route.* That would need the workspace singleton
  shared across routes, or a second load of the folder. It would also give
  the demo two routes to keep apart.

**2. `letterView` is a setting, shown only when it applies.**
- A new boolean setting, `SETTINGS.letterView` (default false), records the
  view.
  - `openLetter` sets it to true.
  - **Workbench** sets it to false, as does opening any page another way (the
    Pages panel or a slot picker).
  - Being a setting, it survives a reload, and in the demo it stays in memory.
- The view shows only while the setting is on, the opened slot (B in Compare,
  A in Single) holds a letter the folder lists, and no share link is open.
  The view makes that slot active, since a reload starts with A active. Otherwise the workbench shows, and the
  setting stays as it was. So a stale setting can't hide the workbench from
  someone whose page isn't a letter.
- `openLetter` also switches to Single for a letter with none before it,
  which matches the spec's "on its own" in both views.

**3. `SheetStage` takes a `letterView` prop.**
- `letterView` is `{ captions, line, lineSlot }`: per-slot captions in place
  of the Compare caption, and the line under the opened letter in place of
  the desk tools. While it's set, the stage shows the sheets at tilt 0° and
  turn 0°, hides Fold, Pose…, and the pose panel, and draws no active
  outline.
- The facing camera overrides the stage's view without writing to it.
  Returning to the workbench shows the stored camera again, so no
  save-and-restore code is needed.
- The sheet element has no way to turn off dragging. So a drag in the letter
  view turns the camera for the moment, but the turn isn't written to the
  stage's view, and the workbench keeps its camera. Fold still plays through
  the sheet handle, so "Accepting plays the fold" holds.
- `useLayout` takes `setLetterChrome`, so the 3D stage and the flat fit leave
  room for the captions, the bar, and the line. The app's grid drops the top
  bar's row, as it does in focus mode.
- *Alternative: a second stage component.* It would duplicate the sheet
  wiring, which is most of the stage's code.

**4. A `LetterView` component for everything above and below the sheets.**
- `components/LetterView.tsx` renders:
  - the top line: **Letters** on the left; on the right, **Workbench** and,
    in the demo, the note;
  - the captions;
  - the line under the opened letter.
- The Workbench passes in what it already has: the folder's letters, the
  active letter, the analysis, and the callbacks for seal, postmark, next
  session, open, and workbench.
- The words live in `components/desk-copy.ts`, as `LETTER_VIEW_WORDS` and
  pure helpers, each with tests:
  - `letterCaption(letter, sameDay)`: "Accepted · Nov 29 · Dana", or with
    "09:00 UTC" when both letters share a date.
  - `letterFit(rowsUsed, rows)`: "Fits · 28 of 60 rows" or "3 rows over · 63
    of 60 rows".
  - `sealedLine(letter)`: "Accepted by Dana".
- Dates come from the letter's name, not its postmark, so a draft has one and
  the caption matches the list.

**5. The Letters list reuses `Menu`.**
- **Letters** is a `Menu` whose items are the folder's letters, newest first,
  each as date and state.
- `Menu` already handles focus, arrow keys, Esc, and closing on choice, and
  opening a letter calls `openLetter`.
- *Alternative: the Pages panel's Letters group in a drawer.* It brings sizes,
  search, New letter, and context files, which is the clutter we're
  removing.

**6. Show changes is a plane computed in `lib/desk`.**
- `changedRows(before, after, cols)` in `lib/desk/changes.ts` returns the
  visual rows of `after` whose source line isn't matched in `before`, by a
  longest-common-subsequence match on whole lines.
  - Letters are at most a few hundred lines, so the O(n·m) table is
    instant.
  - Both letters are laid out with `layoutRows` at the opened letter's
    columns, and every row of an unmatched line is marked, continuations
    included.
- `changesPlane(after, rows, spec)` fills a `Float32Array` with 0.3 on marked
  rows' cells. At 0.3, `heatFill` gives a pale wash, not the hot end of the
  scale. 0.4 read a little strong on the light theme.
- The Workbench passes it as slot B's planes, under the name `changes`, and
  sets the sheet's lens to `model:changes` while Show changes is on. It's
  recomputed when either text changes, memoized on the two texts.
- It's pure and runs on the device. No model, worker, or request is involved.
- *Alternative: a new built-in lens.* That would mean a new lens id across
  the element contract, the settings codec, and the lens menu, for something
  only the letter view uses.

**7. Shortcuts in the letter view.**
- Esc closes the Letters list or an open dialog.
- F doesn't toggle focus mode, since there's nothing left to hide.
- Ctrl/Cmd+S still saves.
- `useShortcuts` gets the letter view's state, and skips focus while it's on.

**8. The demo:**
- `DemoBanner` becomes `DemoNote`, one line: "Letters demo · nothing is
  saved", **Start over**, and **Leave the demo**.
  - `demoSeen`, `seen()`, `demoDone`, and the steps copy are deleted. The
    note also shows above the sheets in the demo's workbench.
- The demo's arrival already calls `openLetter`, so it lands in the letter
  view with no new code.
- **Links out of the demo:** `Topbar` and `HelpMenu` take a `fullLoads` flag,
  which the Workbench sets in the demo. Through a small `PageLink`, the A4
  mark and Help's links then render as `<a href>`, which vinext neither prefetches nor follows
  client-side. Outside the demo they stay `Link`. This keeps the demo
  design's rule of full page loads in and out, and A4 makes no request after
  the demo loads.

**9. Counting controls.**
- The budget (7) is checked in a component-free way: `LetterView`'s copy
  module exports the list of controls the view can show for each state, and a
  test counts them for the demo's draft and sealed cases.
- The by-hand check in the browser counts the buttons and links outside the
  sheets.

## Risks / Trade-offs

- [The workbench's own controls stay busy] → Out of scope by design. The
  letter view is where reviewing happens, and **Workbench** is one click
  away.
- [A setting outlives its context] → The view shows only when the active slot
  holds a letter (Decision 2), so a stale setting can't hide the workbench.
- [Whole-line matching marks a line with a one-character change] → That's
  intended. The person reads the marked line, and in-line diffs are out of
  scope.
- [The wash may read too strong or too faint in one theme] → Checked both
  themes by hand. It's one constant to adjust.
- [Removing the steps loses guidance for first-time demo visitors] → The line
  under the draft offers Seal…, and after sealing, Postmark… and Next
  session…. The note says what the demo is.

## Migration Plan

Nothing is stored in a new format. The new setting defaults to false, so
existing users see the letter view only after they next open a letter.
Rollback is reverting the commit; a leftover `letterView` value is ignored by
the old code.
