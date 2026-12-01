# Tasks

## 1. The desk style (tokens and palette)

- [x] 1.1 Add `PALETTE.deco` to `lib/render/palette.ts`, with the colors in design decision 6; the Vite plugin writes them as `--a4-deco-*`. Verify with tests in `lib/render/palette.test.ts`:
  - each deco color is generated once, as `--a4-deco-<name>`, with the palette's value;
  - each data color but pewter has a contrast ratio of at least 3:1 against `PALETTE.paper`.
- [x] 1.2 Load Josefin Sans 600 through `next/font/google` in `app/layout.tsx`, as a CSS variable used only for engraved labels. Add `components/deco.module.css` with the stepped corners, the double brass rule, the lozenge, and the chevron. Verify:
  - `pnpm build`;
  - the face is served from `/_next/static/_vinext_fonts/` and no font request goes to another host, checked on `pnpm start`.

## 2. The row readout (analysis)

- [x] 2.1 Add `rowReadout(text, spec, { semantic, reference })` in `lib/analysis/readout.ts`, as in design decision 1. It gives each row's fill, kind, tokens, characters per token, repeated terms, duplicate, restatement, change, and findings. Export it from `lib/analysis/index.ts`. Verify with tests in `lib/analysis/readout.test.ts`:
  - kinds for a sentence and `owner: Priya`;
  - characters per token for a JSON line (under 3.3) and a sentence (3.8 or more);
  - repeated-term counts;
  - duplicates on rows 4 and 12;
  - a semantic pair at 0.9 mapped from spans to rows;
  - changes against a reference, and null without one;
  - the findings: warnings for restating, duplicates, and past the page; notes for a term used 4 times, and for a row filling 95% or more.
- [x] 2.2 Add `marksFor(readout, stack)` in `lib/analysis/marks.ts`, mapping rows to `{ color, finding }` and the page mark, by the thresholds in the margin-marks spec. Verify with tests in `lib/analysis/marks.test.ts`, one per stack scenario in the spec, including Repetition before and after the model scores, and rows past the page taking the overflow color in every stack.

## 3. The sheet element (marks, lens-row, highlights, events)

- [x] 3.1 Add `setMarks`, `clearMarks`, and the `marks` attribute to the element and its contract (`lib/render/element/contract.ts`, `a4-sheet.ts`, `state.ts`). Replace `paintInkGauge` with `paintMarks` in `lib/render/paint/rules.ts`: the length is the fill, the color comes from the marks or is gray, a lozenge marks a finding, a ring surrounds a ringed row's mark, muted and hidden apply, and the page mark sits in the top margin. Regenerate the element's types (`pnpm gen:element-types`). Verify with tests in `paint.test.ts` and `contract.test.ts`:
  - a jade row and a warning lozenge are drawn;
  - a wrong row count throws a RangeError;
  - stale marks paint the gray gauge;
  - muted draws pewter at 45% alpha;
  - hidden draws no row marks but the page mark.
- [x] 3.2 Add the `lens-row` attribute: `charStyles` and `paintPlane` limit the lens to that row. Add `setHighlights` and `clearHighlights`, painted under the glyphs in `PALETTE.deco.highlight`. Verify with paint tests: Tokens on one row with Ink elsewhere, and two "rollout" ranges highlighted under the Structure lens.
- [x] 3.3 Add mark hit-testing (`markAt` in `rules.ts`, through `flat-view.ts` and `paper-view.ts`) and the `a4-mark` event, as in design decision 2: dispatch on change only; bounds are exact in Flat and a box around the pointer in 3D. Add `markBounds(row)` to the element, and `caretOffset()` and `markBounds()` to `A4SheetHandle`. Verify:
  - with tests in `lib/render/paper/paper.test.ts`: a ray at the sixth row's mark on paper tilted 32° hits `markAt` row index 5, and above row 1 the page mark;
  - by hand in the browser: hovering in Flat and in 3D fires one event per mark entered, and only the page mark fires when hidden.
- [x] 3.4 Update the README's `<a4-sheet>` section for `marks`, `lens-row`, `setMarks`, `setHighlights`, and `a4-mark`. Verify that the README's attribute list matches `contract.ts` (`pnpm lint:element-types` passes).

## 4. Cards and settings (app)

- [x] 4.1 Add `SETTINGS.marginStack`, `SETTINGS.markers`, and `SETTINGS.stackOnPage` in `lib/persist/settings.ts`, and the one-time mapping from the old `lens` setting, as in design decision 3. Verify with tests: Structure maps to Shape on the page, Syntax to Cost, Ink to nothing shown, and the mapping runs once.
- [x] 4.2 Add `components/margin-copy.ts`: each stack's reading, the finding sentences, the page card's lines, and "nothing to compare against". Verify with `components/margin-copy.test.ts`, covering the spec's card scenarios and no trust or score wording.
- [x] 4.3 Add `RowCard` and `PageCard`:
  - placed by the event's bounds;
  - a 150 ms grace period while the pointer moves between the marks and the card;
  - Esc to close;
  - Go to row N, ringing the source row;
  - Mark "term" and Unmark, through `setHighlights`;
  - Show on the page and Hide from the page;
  - the row preview through `lens-row`.

  Styled with `deco.module.css`. Verify `pnpm typecheck` and `pnpm lint`. The behavior is checked in 6.1.
- [x] 4.4 In the Workbench:
  - compute the readout per slot, memoized on the text, the semantic findings for that text, and the reference (the letter before, or the other slot in Compare);
  - call `setMarks` through `A4Sheet`;
  - set `marks`, the sheet lens (Ink, the stack's lens, or the Models panel's plane), and `lens-row`;
  - open cards from `a4-mark` and from Ctrl+. in `useShortcuts`;
  - show the legend while a stack is on the page.

  The letter view takes Changes or Shape, and shows Shown as muted. Verify `pnpm test` and `pnpm typecheck`.
- [x] 4.5 Remove the lens buttons, built-in and model, from `components/workbench/Topbar.tsx`. Model planes stay reachable through the Models panel's Show on the page. Verify:
  - `pnpm lint:unused` reports nothing left from the lens tabs;
  - at 1440 × 900, the top bar is one row at most 56 px tall.

## 5. The margin reel

- [x] 5.1 Add `components/workbench/MarginReel.tsx`, with the "Margin shows" and Markers selects as the source of truth, and an `aria-hidden` canvas. Place it at the desk's bottom left in the workbench, with the lens legend above it, and hide it in focus mode and the letter view. Verify `pnpm typecheck`, and by hand that the selects alone choose the stack and the Markers mode.
- [x] 5.2 Add the reel's 2D renderer, `lib/render/reel/fallback.ts`: the drum's faces foreshortened by the cosine of their angle, the stepped brass bezel, the knurled knob, engraved capitals, and wrapping. Add the shared motion, `motion.ts`: a damped spring that settles within 250 ms with at most one overshoot, or a direct move under reduced motion. Also add the input: a drag on the drum or the knob, and the wheel, each turning the drum by its own distance at its own speed (wheel `deltaY` in pixels, line mode scaled by 16), settling 120 ms after the last wheel event; and a click above or below. Verify with tests in `lib/render/reel/motion.test.ts` (settling time, one overshoot, wrapping past Changes to Shape, five names' worth of wheel deltas in 250 ms landing five names on, line-mode deltas, no motion after input stops beyond settling, one stack reported per turn, a wheel gesture that began outside passing through, the reduced-motion path), and by hand in the browser with a mouse wheel and a trackpad.
- [x] 5.3 Add the WebGPU renderer, `lib/render/reel/scene.ts`, `shader.ts`, and `labels.ts`, on the shared device:
  - an 8-face cylinder, a 48-ridge knob, and the bezel;
  - GGX brass, black lacquer, and an ivory label atlas baked after `document.fonts.load`;
  - lit from the sheet's `light` azimuth;
  - frames only while moving.

  It falls back to 5.2 on any failure. Add `lib/render/reel/index.ts` to `LAZY_MODULES` in `scripts/check-bundle.ts`. Verify:
  - `pnpm check:bundle`: the first load holds none of the reel;
  - by hand: the 3D reel at 1× and 2× pixel ratio, highlights following a light change to 90°, and no frames while it's still (no requestAnimationFrame callbacks in a 5-second idle trace).
- [x] 5.4 Update the README's lens and workbench sections: the margin stacks, Show on the page, Markers, the reel, the cards, and Ctrl+.. Verify that the README no longer mentions lens tabs in the top bar.

## 6. Integration checks

- [x] 6.1 Run `pnpm check`, and verify that it passes.
- [x] 6.2 On `pnpm dev`, verify the margin-marks, margin-reel, and desk-style scenarios by hand, in light and dark themes, in Flat and 3D:
  - each stack's colors;
  - cards by hover and by Ctrl+.;
  - Go to row, Mark, and Show on the page;
  - Muted and Hidden;
  - the page card;
  - the reel by drag, wheel, knob, and select, with wrapping and reduced motion;
  - the letter view's muted Changes marks with no reel;
  - no network request while turning stacks and opening cards.
- [x] 6.3 On the production build (`pnpm start`), verify that the first load and `/demo/letters` make no request for the reel before first use, and that the demo still makes no request after it opens.

## Workflow follow-up

- Commit, push, and watch CI and the deploy. Then verify the reel and the marks on a4.marsh.build.
- Archive the change, syncing `margin-marks`, `margin-reel`, and `desk-style` (new) and `visual-lenses`, `a4-sheet-element`, `workspace-layout`, and `letter-view` into the main specs. Add the three new specs to the README's spec list.
