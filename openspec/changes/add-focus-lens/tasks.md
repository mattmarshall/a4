# Tasks

## 1. Motion

- [x] 1.1 Give `SpringValue` a critically damped `{ response }` mode beside its stiffness and damping, and export it from `lib/render`. Verify with `spring.test.ts`: a 0.2 s response settles within 250 ms with no overshoot, reduced motion jumps, and the reel's existing tests still pass.

## 2. The element: spotlight, painting rows, and removing the strips

- [x] 2.1 In `contract.ts`, remove `A4Focus`, `checkFoci`, and `a4-strip`. Add `checkSpotlight`, which throws a RangeError for an amount outside 0 to 1 or a row outside the grid, and add the `a4-paint` event. Regenerate the JSX types. Verify with `contract.test.ts` cases for each error and the event map.
- [x] 2.2 In `a4-sheet.ts`, remove the foci, lifts, strips, slots, and `stripBounds`. Add `setSpotlight` and `clearSpotlight`, keyed by text like the highlights. Add `paintRows(canvas, first, last, cellPx)` over the strip painter, renamed `paintRows`. Dispatch at most one `a4-paint` per frame when the page model changes. Verify with element tests: the spotlight's range errors, a spotlight dropped when the text changes, the canvas size from `paintRows` at a pixel ratio of 2, and one `a4-paint` per typed character.
- [x] 2.3 In 3D, remove the focus pipelines, buffer, strip textures, `slotQuad`, `setStrips`, `pickStrip`, and `FOCUS_WGSL`. Replace the `brass` uniform with `shade` (amount, y0, y1, edge) at offset 36. In the paper fragment shader, darken by 0.47 × amount outside the band, with a 0.3 mm smoothstep edge. Verify with `uniforms.test.ts` (both structs match) and the browser check in 7.1.
- [x] 2.4 In flat rendering, remove `FlatFocusLayer` and the `.focus*` styles. Add a shade layer to `FlatView`, with a mask band at the fractional row, hidden in print. Verify that a flat sheet with `setSpotlight(text, { row: 4, amount: 1 })` shades every row but 4, by test or in the browser check.
- [x] 2.5 Delete `lib/render/focus/`, `strips.ts`, and `flat-focus.ts` with their tests. Delete `paintSlots`, `PaintSlot`, `withSlots`, `PageModel.slots`, `deco.hollow`, `deco.hollowEdge`, the theme's `slot`, and the strip picking in `PaperView`. Verify that `pnpm typecheck`, `pnpm test`, and knip are clean, and that the palette test still passes.

## 3. The intent model and scrolling, as pure functions

- [x] 3.1 In `line-focus.ts`, replace `hoverStep`, `PAUSE`, `HOVER_IDLE`, `hoverDeadline`, and `shownRow` with `INTENT` and `intentStep`. `INTENT` holds calm 0.35 px/ms, hold 70 ms, hysteresis 0.22, grace 240 ms, and warm 700 ms. `intentStep` covers the speed average, resting, watching, focused (pointer, keys, or peeking), and leaving. Verify with `line-focus.test.ts` cases for each scenario in The pointer's intent and Focus follows the caret: a pass at 1 px/ms, slowing for 70 ms, browsing, the edge of a row, leaving and coming back, coming back soon after, and peeking while the keys hold the focus.
- [x] 3.2 Add `wheelStep` and the settle function. Cover notches against continuous scrolling, one row per pitch, 30% past the ends clamped at 0.8 row, settling 140 ms after the last event on the nearest row with text in the direction of travel, a gesture under half a row stepping one row, and Ctrl passing through. Verify with tests for each scenario in Scrolling the lens.
- [x] 3.3 Remove `relatedRow`, `matchedRow`, `blockRows`, `fociFor`, and the `block` action from `focusKey`. Make `next` and `previous` step from the row in focus. Verify with `focusKey` tests: Alt+H returns null, and stepping after a scroll continues from the lens's row.

## 4. The lens

- [x] 4.1 Create `components/workbench/FocusLens.tsx` and its CSS module, with the band's geometry (centered in the visible desk, W = width − 32, cw = W / (cols + 8), pitch 1.5 × ch, three pitches plus the rail). Verify in the browser that a short line and an 80-column line share a cell size, and that the band stays put through Alt+N.
- [x] 4.2 Add the five row canvases, painted with `paintRows`, repainted on `a4-paint`, on a resize, or when a canvas's row changes. Each frame, set the offset, a blur of 2.6 px per row, and an opacity of 1 − 0.32 per row, with the track's edge mask. Verify the scenarios in The neighbors (at rest and halfway) from the canvases' computed styles.
- [x] 4.3 Add the springs (E, P, and S) with an rAF loop that runs only while one moves, `setSpotlight` on every sheet each frame, the desk shade overlay at 0.33 × E, the cross-fade on a change of sheet, and reduced motion. Verify the scenarios in Focus motion, including no frames for 1 s at rest, and the Compare scenario in One focus in the scene.
- [x] 4.4 Add the lens's pointer handling. It takes the pointer only above E 0.5, resting on it keeps the focus, and a press puts the caret at the row and column under the pointer, after which the keys hold the focus. Add the non-passive wheel handler that feeds `wheelStep`, and report the center row only when it changes. Verify the scenarios in Pressing the lens and Scrolling the lens in the browser.
- [x] 4.5 Split `RowCard` into `RowReadout`. Render the rail's two lines, ending in an ellipsis, and the actions. Remove `RowCard` and its `place` placement, and keep `PageCard`. Verify the Row readouts and Readout actions scenarios, including Mark "rollout" highlighting in the lens, and that no card opens for the focused line.

## 5. The Workbench

- [x] 5.1 Rebuild `useLineFocus` around `intentStep`. Keep the machine in a ref, feed it pointer samples from the desk and rows from `a4-mark`, and keep one focus across both sheets. Remove the foci and the strip. Verify with the line-focus tests from group 3, and in the browser with Compare.
- [x] 5.2 Drop the `foci` and `onStrip` props from `A4Sheet` and `SheetStage`. Add `setSpotlight` and `paintRows` to `A4SheetHandle`. Render `FocusLens` in the desk. Wire Go to row through `ringRow`, along with Mark and Show on the page. Make `useMarginMarks` preview the row in focus. Verify with `pnpm typecheck` and by stepping through a page in the browser.
- [x] 5.3 In `useShortcuts`, drop the block action and keep the escape order: the line focus, then the page card, then dismissing. Verify that Esc leaves the focus first, and that Alt+H types as usual.

## 6. Docs and checks

- [x] 6.1 In the README, rewrite the Line focus section: the lens, the shade, intent, scrolling, the readout, keys, and pressing. Update the element docs: `setSpotlight`, `clearSpotlight`, `paintRows`, and `a4-paint`, with a note that `setFoci`, `clearFoci`, `stripBounds`, and `a4-strip` were removed. Update the How it works entry. Verify that the README's links and code names resolve.
- [x] 6.2 Update the `line-focus` screenshot view (light and dark) for the lens. Verify that `pnpm screenshots` produces both images, showing the lens and the shade.
- [x] 6.3 Run `pnpm lint:code`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and the bundle guard. Verify that all of these are clean and the bundle stays within budget.

## 7. Browser check

- [x] 7.1 Using `/demo/letters`, which saves nothing, check the following in 3D at a tilt of 32° and a turn of 20°, and in flat:
  - a fast pass brings nothing up;
  - slowing on a mark brings its line up;
  - browsing scrolls through the rows;
  - the 240 ms grace and the 700 ms warm window;
  - the keys: Ctrl+., Alt+N, Alt+G N, the arrows, Esc, and Ctrl+G;
  - a trackpad scroll that settles, a wheel notch, and the pull at the ends;
  - pressing a neighbor's line;
  - Compare holds one focus;
  - the shade follows the tilt;
  - no frames at rest;
  - no network requests.

  Verify with notes and a screenshot of each rendering.

## 8. Hand checks

- [ ] 8.1 On a Mac, in Chrome and Safari: with nothing in focus, Option+N then N types ñ; with a line in focus, Alt+N moves the focus with no stray dead-key character.
- [ ] 8.2 On the desk: with Hidden markers, the margin brings up nothing and Ctrl+. still works; with Muted markers, slowing on a mark still works; under reduced motion, the lens appears with no fade or scroll.
- [ ] 8.3 Scroll the lens with a trackpad, including its momentum, and with a mouse wheel. Both should step and settle as the specs say.

## Workflow follow-up

- On archive, rewrite `line-focus`'s Purpose for the lens. The sync keeps a main spec's Purpose as it is, and the current one describes lifted strips.
