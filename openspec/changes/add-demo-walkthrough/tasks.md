# Tasks

## 1. Copy and the guide's model

- [x] 1.1 Add `components/walkthrough-copy.ts` with the six cards (label, title, body) and the six guide steps (title, body, button), as the design gives them. Add `walkthrough-copy.test.ts`. Verify that each body is at most 30 words, that every string is in sentence case, and that none matches the demo's banned words (truth, trust, score, verified).
- [x] 1.2 Add `components/workbench/demo-guide.ts` with `GuideSignals`, `guideStep`, and `guideTarget`. Verify with `demo-guide.test.ts`: the steps in order; skipping ahead (sealing first lands on "Read the postmark"); returning a letter counts as sealing; the last step lights nothing.
- [x] 1.3 Add `introSeen()` and `markIntroSeen()` to `demo-workspace.ts`, in module state that is kept across Start over. Verify with `demo-workspace.test.ts`: the flag survives `startOverDemo()` and starts unset in a fresh module.

## 2. The introduction

- [x] 2.1 Add `components/workbench/IntroDeck.tsx` and its CSS module:
  - a native `<dialog>` opened with `showModal()`, labeled "Letters demo introduction", with a dimmed backdrop;
  - six A8 cards at k = clamp((innerHeight − 160) / 74, 3, 4.2) px/mm;
  - engraved index labels, and the double brass rule;
  - Next, Back, Enter, and the arrow keys; Skip the introduction; Esc through `cancel`; Start on the last card;
  - focus on Next when it opens.

  Verify in the browser at 1440 by 900 that the cards are at least 156 by 222 px with a height of 1.42 times their width, and that the Stepping through scenario holds.
- [ ] 2.2 Add dealing: a 240 ms transition with one overshoot, and none under `prefers-reduced-motion`. Verify in the browser with reduced motion emulated: Next shows the next card at once.
- [x] 2.3 Open the deck from the Workbench on mount when the session is the demo and `introSeen()` is false, and mark it seen when the deck closes. Verify the scenarios Arriving, Skipping, and Behind the deck: a click where Seal… sits opens nothing, and 20 presses of Tab keep focus within the deck.

## 3. The guide

- [x] 3.1 Add `components/workbench/DemoGuide.tsx` and its CSS module:
  - the A8 card at 2.4 px/mm, 16 px from the desk frame's bottom-left;
  - the overlap test against each sheet's `pageBounds()`, rerun on resize, with the 28 px tab ("Guide · 2 of 5") when the card would cover a page;
  - Hide, and the tab opening the card again;
  - I've read it, and Replay intro on the last card;
  - the step text in an `aria-live="polite"` region;
  - focus moving to the guide when the deck closes.

  Verify the Wide desk scenario at 1920 by 1080, and the Narrow desk scenario at a width where the card can't fit.
- [x] 3.2 Have the Workbench keep `GuideSignals` for the demo: set `changes` when Show changes turns on in the letter view, `sealed` when the draft has a postmark, and `postmark` and `nextSession` in `openPostmark` and `openNextSession`. Render `DemoGuide` only while the letter view shows. Verify the Following the guide, Skipping ahead, Returning the letter, and Off to the workbench and back scenarios in the browser.
- [x] 3.3 Give `LetterLine` a `lit` prop that sets `data-guide-lit` and `aria-describedby` on its matching button. Add the brass ring with a glow that pulses every 1.6 s, holding still under reduced motion. Verify that the lit button changes with each step and that no button is lit on the last step.
- [x] 3.5 Add `pageBounds()` to `<a4-sheet>`: `ndcBounds` in `lib/render/paper/camera.ts`, the renderer's and the paper view's client box, the flat view's page box, the contract, and the `A4Sheet` handle. Verify with `paper.test.ts`: a facing A4 page projects centered at 1.414 times as tall as wide, and at a fixed scale it's 210 mm times that scale wide; and in the browser, in flat and 3D, that the box matches the drawn page.
- [x] 3.4 Start over: verify that the deck stays closed and the guide returns to "Read the draft", and that a reload opens the deck on card 1, per The walkthrough after Start over and A reload.

## 4. Docs and checks

- [x] 4.1 Update the README's Letters demo section: the introduction, the guide and its steps, Replay intro, the intro showing on each visit but not on Start over, and that the walkthrough stores nothing. Verify that the section reads consistently with the letters-demo spec.
- [x] 4.2 Check the letter view's control count in the browser with the guide showing: 6 on the draft and 7 after sealing, not counting the guide's buttons. Verify the With the guide scenario.
- [x] 4.3 Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm check:bundle`, and confirm in the browser's network panel that the walkthrough makes no requests. Verify that all of these are clean.

## 5. Hand checks

- [ ] 5.1 Read the six cards and the six guide steps as a first-time visitor would, on a laptop and on a phone, and confirm the tab fallback reads well where the card doesn't fit.
