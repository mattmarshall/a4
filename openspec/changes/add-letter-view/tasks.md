# Tasks

## 1. Changed rows (desk)

- [x] 1.1 Add `lib/desk/changes.ts`, as in design decision 6:
  - `changedRows(before, after, cols)`: the visual rows of `after` whose source line has no match in `before`, by a longest-common-subsequence match on whole lines.
  - `changesPlane(after, rows, spec)`: a `Float32Array` with one value per cell of `after`'s grid (`cols` × max(page rows, rows used)), 0.3 on marked rows and 0 elsewhere.

  Export both from `lib/desk/index.ts`. Verify with tests in `lib/desk/changes.test.ts`:
  - "a", "b", "c" before "a", "B", "c", "d" marks rows 2 and 4 only;
  - a changed 100-character line at 80 columns marks both of its rows;
  - identical texts mark nothing, and an empty `before` marks every row;
  - the plane's length and values match the marked rows.

## 2. The letter view's words (copy)

- [x] 2.1 In `components/desk-copy.ts`, add `LETTER_VIEW_WORDS` (Letters, Workbench, Show changes, Hide changes) and these helpers, as in design decisions 4 and 9:
  - `letterCaption(letter, sameDay)`;
  - `letterFit(rowsUsed, rows)`;
  - `sealedLine(letter)`;
  - `letterViewControls(state, { demo, hasBefore })`.

  Verify with tests in `components/desk-copy.test.ts`:
  - **Captions:** "Accepted · Nov 29 · Dana", "Returned · Nov 30 09:00 UTC · Matt" beside "Draft · Nov 30 14:30 UTC", and "Broken seal · Nov 28";
  - **Fit:** "Fits · 28 of 60 rows" and "3 rows over · 63 of 60 rows";
  - **Sealed line:** "Accepted by Dana";
  - **Control counts:** 6 for the demo's draft, 7 once it's sealed, and never more than 7 in any state.
- [x] 2.2 In `components/demo-copy.ts`, replace the banner's copy with the note's: "Letters demo · nothing is saved", Start over, Leave the demo, and their hints. Delete the steps, `done`, `showPostmark`, and `showNextSession`. Verify that `components/demo-copy.test.ts` checks the note and the absence of steps, and that `pnpm lint:unused` reports no unused export.

## 3. Which view shows (layout)

- [x] 3.1 Add `SETTINGS.letterView` (a flag, default false) in `lib/persist/settings.ts`. In `components/workbench/stage.ts`, add `letterViewShown({ setting, activeIsLetter, shared })`, as in design decision 2. Verify with tests in `components/workbench/stage.test.ts`: the view shows only when the setting is on, the active slot holds a letter, and no share link is open.
- [x] 3.2 In the Workbench's `openLetter`:
  - set `letterView` to true;
  - open a letter with none before it in Single, slot A.

  Verify `pnpm typecheck`. The behavior is checked in 5.4.

## 4. The stage (SheetStage)

- [x] 4.1 Add optional `captions`, `line`, and `camera` props to `SheetStage`, as in design decision 3:
  - `captions` replaces the Compare caption, and `line` replaces the desk tools;
  - `camera` overrides tilt and turn without writing them to the stage's view, and turns off drag-to-turn while set.

  Verify `pnpm typecheck`, and that the workbench's stage renders as before when the props are absent. The by-hand check is 5.4.

## 5. The letter view (component and Workbench)

- [x] 5.1 Add `components/LetterView.tsx`, as in design decisions 4 and 5:
  - the top line: Letters as a `Menu` of the folder's letters, newest first, each with date and state; Workbench; and a slot for the demo's note;
  - the captions;
  - the line under the opened letter: for a draft, fit, Show changes, and Seal…; for a sealed letter, the sealed line, Show changes, Postmark…, and Next session….

  Its words come from 2.1. Verify `pnpm typecheck` and `pnpm lint`.
- [x] 5.2 In `components/Workbench.tsx`, when `letterViewShown` is true:
  - render no `Topbar`, `LibraryPanel`, Inspector, lens legend, or focus bar;
  - give `SheetStage` the letter view's captions, line, and `camera` `{ tilt: 0, turn: 0 }`;
  - hold Show changes, off whenever a letter opens. While it's on, pass `changesPlane` as slot B's `changes` plane (memoized on both texts) and set B's lens to `model:changes`;
  - have Workbench set `letterView` to false;
  - in `useShortcuts`, skip F (focus mode), and have Esc close the Letters list first.

  Verify `pnpm typecheck` and `pnpm test`.
- [x] 5.3 Style the letter view in `app/globals.css`, as text-weight controls on one line with no borders or panels, and the captions in the secondary text color. Verify by hand in light and dark themes, and that the changes wash reads as pale in both (adjust the value in 1.1 if not).
- [ ] 5.4 Verify the `letter-view` scenarios by hand on `pnpm dev`, with a real folder of 2+ letters:
  - opening the newest and the first letter;
  - nothing from the workbench showing;
  - the captions, and the same-day time;
  - the fit line, and the line after accepting;
  - Show changes marking the right rows;
  - the Letters list, Workbench, and reload;
  - in 3D: tilt 0° at the letter view, the fold on Accept, and tilt 32° back in the workbench.
- [x] 5.5 Update the README's Letters section: opening a letter shows the letter view, its line, Show changes, the Letters list, and Workbench. Verify that the README describes each control the view can show and no longer says a letter opens in Compare.

## 6. The demo

- [x] 6.1 Replace `components/workbench/DemoBanner.tsx` with `DemoNote`, one line with Start over and Leave the demo. Show it in the letter view's top line, and above the sheets in the demo's workbench. Delete `demoSeen`, `seen()`, and `demoDone` from the Workbench, and the banner's step styles from `app/globals.css`. Verify `pnpm lint`, and by hand: the demo opens in the letter view with "Accepted · <date> · Dana" beside "Draft · <date>", and the note, with no steps.
- [ ] 6.2 Give `Topbar` and `HelpMenu` a `fullLoads` prop, which the Workbench sets in the demo, so the A4 mark and Help's two links render as plain `<a href>`, as in design decision 8. Verify on `pnpm build` and `pnpm start`:
  - in the demo's workbench, 10 seconds after load, `performance.getEntriesByType("resource")` has no request for `/` or `/?_rsc=…`;
  - choosing the A4 mark loads `/` in full;
  - at `/`, the A4 mark is still a `Link`.
- [x] 6.3 Update the README's Letters demo section (the letter view, the note, Start over, and Leave the demo), and the comments in `components/workspace/demo-workspace.ts` and `components/LettersDemo.tsx` that mention the banner. Verify `grep -rn -i "banner\|steps" components/LettersDemo.tsx components/workspace README.md` finds nothing stale about the demo.

## 7. Integration checks

- [x] 7.1 Run `pnpm check` (lint with unused exports and dependency rules, tests, types, build, and the bundle check), and verify that it passes.
- [ ] 7.2 On the production build, walk through the demo and verify:
  - 6 controls on arrival, and 7 after accepting;
  - Postmark… and Next session… show the same records as before;
  - Start over keeps the signer;
  - no request after load;
  - the visitor's local storage is unchanged.

  Then, at `/` with a real folder, verify that the visitor's own workbench opens as it did before any letter is opened.

## Workflow follow-up

- Commit and push. Watch CI and the deploy, and verify `/demo/letters` live: the letter view, and only the host's beacon after load.
- Archive the change, syncing `letter-view` (new), `letters`, and `letters-demo` into the main specs, and add `letter-view` to the README's spec list.
