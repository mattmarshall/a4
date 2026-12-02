# Tasks

## 1. A shared spring

- [x] 1.1 Move the damped spring out of `ReelMotion` into `lib/render/motion/spring.ts`: stiffness 2500, damping 70, a step function, and a settled test, as in design decision 6. Have the reel use it. Verify:
  - new tests in `lib/render/motion/spring.test.ts`: a step from 0 to 1 settles within 250 ms with at most one overshoot, and jumps under reduced motion;
  - `lib/render/reel/motion.test.ts` passes unchanged.

## 2. Strip geometry and painting (pure)

- [x] 2.1 Add `stripLayout` in `lib/render/focus/layout.ts`, as in design decision 2: slot extent (used columns, at least 8, including the caret's column), size (1.5× the slot's cells, at least 16 CSS px, fitted to the canvas less 16 px each side), placement (above with an 8 px gap, or below), related strips at 75% beside the primary, and blocks scaled to fit. Verify with tests in `lib/render/focus/layout.test.ts`, one per line-focus scenario on size and placement:
  - row 0 on a sheet that fills the canvas goes below;
  - "Gotchas." is 8 columns wide;
  - a long line fits the canvas width;
  - no strip covers its slot;
  - a related strip doesn't overlap the primary.
- [x] 2.2 Add `paintStrip` and the `paintSlots` layer in `lib/render/paint/`, and `PageModel.slots`, as in design decision 4. The strip shows the row run's cells, lens, highlights, caret, and selection, without grain, rulers, or marks. Verify with tests in `lib/render/paint/paint.test.ts`:
  - a strip's canvas matches the run's size at the requested cell height;
  - a lens on the focused row appears in the strip;
  - a slot darkens its rows' band and no other rows.

## 3. The element's foci API

- [x] 3.1 Add `A4Focus`, `setFoci(text, foci)`, `clearFoci()`, `stripBounds()`, and the `a4-strip` event to `lib/render/element/contract.ts` and `a4-sheet.ts`. Foci are keyed by text, with RangeErrors for rows outside the grid, more than 3 foci, or 2 primaries. Export the types from `lib/render/index.ts` and regenerate the element types (`pnpm gen:element-types`). Verify:
  - tests in `contract.test.ts` and `state.test.ts` for each RangeError, and for stale foci ignored after the value changes;
  - `pnpm lint:element-types`.
- [x] 3.2 Document `setFoci`, `clearFoci`, `stripBounds()`, and `a4-strip` in the README's element section, and verify that the documented calls match the generated types.

## 4. The 3D focus pass

- [x] 4.1 Add the focus pass to `PaperRenderer`, as in design decision 3:
  - slot corners from `deform()`;
  - each strip unprojected to one view depth, 40 mm nearer the eye than the slot, with the depth clamped to at least 1.2 × the near plane's distance;
  - the strip shadow projected along the light onto the slot's plane, with the stencil-once rule;
  - four brass side faces, depth-tested and not written;
  - the strip lit by the lamp, with brass and lacquer from `PALETTE` as uniforms.

  Run pipeline creation in a validation error scope. Verify:
  - a test in `lib/render/paper/uniforms.test.ts` that the new WGSL struct's offsets match the packed uniforms;
  - a Node test that the strip's four corners project to a level rectangle at a tilt of 32° and a turn of 20°.
- [x] 4.2 Draw the strips from `PaperView`, uploading one texture per focus from `paintStrip` and repainting only when its content or size changes. Verify on `pnpm dev`:
  - at a tilt of 32°, a turn of 20°, and with a curl, `setFoci` on row 9 shows a level, sharp strip joined to its slot by four brass faces;
  - setting the light to 90° moves the strip's shadow and highlight;
  - `__a4TexturePaints` grows by at most 1 per keystroke in the focused line.
- [x] 4.3 Test strips before the paper in `PaperView`'s picking, with a ray–quad test nearest first. A press on a strip selects its row and column. The marks column keeps priority for hover, as in design decision 7. Verify:
  - a Node test of the ray–quad hit and its cell mapping;
  - on `pnpm dev`, a click on the strip's tenth cell puts the caret at row 9, column 10;
  - hovering a mark under the strip still dispatches `a4-mark`.

## 5. The flat focus layer

- [x] 5.1 Add the 2D focus layer to `FlatView`, as in design decision 5: faces, a drop shadow away from the lamp's azimuth, and the strip canvas. It's sized to the stage, and takes the pointer only over a strip. Verify on `pnpm dev`, with the sheet set to render flat:
  - `setFoci` on row 9 lifts a joined, shadowed strip clear of its slot;
  - a click on the strip places the caret in row 9;
  - the margin marks still respond under the strip.

## 6. Motion and strip events

- [x] 6.1 Rise and sink strips on the shared spring, with a `requestAnimationFrame` loop only while a strip's lift is moving. Under reduced motion, a strip appears in place. Dispatch `a4-strip` when the primary strip settles, and again on resize, view, and pose changes. Verify:
  - tests with a fake clock: a strip settles within 250 ms with at most one overshoot, sinks within 250 ms, and the loop stops when it settles;
  - on `pnpm dev`, a Performance recording shows no frames for 1 second after a strip settles;
  - one `a4-strip` event fires per settle, and one with null after `clearFoci()`.

## 7. Line focus in the workbench

- [x] 7.1 Add the hover pause as a pure state machine in `components/workbench/line-focus.ts`: 200 ms to come up, 100 ms to switch while up from the pointer, and 150 ms of grace on leaving, canceled by reaching the caption. Verify with tests in `components/workbench/line-focus.test.ts`, one per scenario in the line-focus spec's hover pause requirement, including 10 marks passed at less than 200 ms each bringing nothing up.
- [x] 7.2 Add `useLineFocus` (design decision 8). It owns the row focus and the row card, takes them over from `useMarginMarks`, and hands each sheet its foci:
  - the primary;
  - a related focus from `duplicateOf`, or `closest` at or above `RESTATE_SIMILARITY`;
  - in Compare, the matched line on the other sheet from `matchedLines`;
  - a block from `layoutRows`.

  Keys focus follows the caret through `keyup`, `pointerup`, and `input` from the sheet. A pointer focus returns to the caret's row after the grace. Hidden markers bring up no focus from hovering. Verify:
  - tests in `line-focus.test.ts` for the related choice (duplicate over restatement), Compare's match and no match, the block's rows, and returning to the caret's row;
  - `margin.test.ts` still passes.
- [x] 7.3 Pass foci through `A4Sheet.tsx` and `SheetStage.tsx` to `setFoci`. Place the row card as the strip's caption in `MarginCards.tsx`, from `stripBounds()` or the latest `a4-strip`: on the side of the strip away from its slot, and aligned to its left edge. Go to row brings that row into focus. Verify on `pnpm dev`:
  - the caption sits on the side of the strip away from its slot, and follows it on resize;
  - crossing from the mark to the caption keeps the focus;
  - Go to row 7 lifts row 7.
- [x] 7.4 Update the README's margin marks section for the line focus, the hover pause, and the caption. Verify that its described behavior matches the spec scenarios.

## 8. Keys

- [ ] 8.1 Add the focus keys to `useShortcuts`, matched by `e.code`, as in design decision 9:
  - Ctrl+. focuses the caret's line, or leaves it;
  - while a line is in focus: Alt+N and Alt+P, the Alt+G prefix with N or P (waiting 1 second), Alt+H, and Ctrl+G or Esc to leave;
  - the focus comes first for Esc;
  - Alt keys pass through when nothing is in focus.

  Write the key mapping as a pure function. Verify:
  - tests for each key, the prefix's timeout and cancel, the first and last rows, and Alt+N with nothing in focus passing through;
  - on `pnpm dev` in Chrome and Safari on a Mac, Option+N then N types ñ with nothing in focus, and Alt+N moves the focus with no stray dead-key character while a line is in focus.
- [x] 8.2 Document the focus keys in the README beside Ctrl+., and verify that each documented key works on `pnpm dev`.

## 9. Integration checks

- [x] 9.1 Add a line focus view to `scripts/screenshots.ts`, showing a 3D sheet with row 9 and its related row in focus. Add the view to the README's screenshots. Verify that the script writes the image and the README links it.
- [x] 9.2 Run `pnpm check`, including `check:bundle`, and verify that it passes. If the element's chunk crosses its budget, record the measured size and raise the budget in the same commit.
- [ ] 9.3 On `pnpm dev`, verify the line-focus scenarios and the modified margin-marks scenarios by hand, in light and dark themes, in Flat and 3D:
  - the hover pause;
  - keys and the caret;
  - related lines on one sheet and in Compare;
  - a block;
  - the caption and its actions;
  - Muted and Hidden;
  - reduced motion;
  - typing in a focused line;
  - deleting it;
  - no network request while stepping through 20 lines and hovering 10 marks.

## Workflow follow-up

- Commit, push, and watch CI and the deploy. Then verify the line focus on a4.marsh.build.
- Archive the change, syncing `line-focus` (new), `a4-sheet-element`, and `margin-marks` into the main specs. Add `line-focus` to the README's spec list.
