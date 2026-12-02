# Design

## Context

- **The page:** the Letters demo is the Workbench on an in-memory workspace
  (`LettersDemo` → `Workbench demo={session}`). It mounts afresh on Start
  over, because its key is the session's id.
- **The demo's state:** `components/workspace/demo-workspace.ts` holds the
  demo in module state, which survives Start over but not a reload.
- **On arrival:** the Workbench opens the draft in the letter view, beside
  the accepted letter.
- **The letter view's controls:** `LetterLine` renders Show changes, Seal…,
  Postmark…, and Next session…. `letterViewControls` (desk-copy.ts) decides
  which ones show, within the letter-view spec's budget of 7.
- **The words:** `demo-copy.ts` holds the demo's text, and its test bans
  claims of truth, trust, and scores.
- **The line focus:** step 1's text names it, and `add-focus-lens` brings
  it. That change is applied but not archived, so this one lands after it.

## Goals / Non-Goals

**Goals:**
- The guide's progress is a pure function of what the visitor has done,
  tested in Node.
- The walkthrough adds nothing to storage, makes no request, and runs only
  in the demo.
- Nothing the walkthrough draws covers a sheet, except the deck, which is
  modal and dims the desk on purpose.

**Non-Goals:**
- A general tour framework. There are two components, made for this demo.
- Remembering that the introduction was seen across reloads.

## Decisions

### 1. The deck is a native modal `<dialog>`

`IntroDeck` uses `showModal()`.
- **Top layer:** the browser puts the dialog in the top layer, makes
  everything behind it inert, keeps focus inside it, and sends Esc as a
  `cancel` event, which the deck treats as Skip. That covers the scenario
  "Behind the deck" without a hand-built focus trap.
- **The dimmed desk:** the dialog's `::backdrop` dims it.
- **Labels and focus:** the dialog is labeled "Letters demo introduction",
  and Next takes focus when it opens.
- **Rejected:** an overlay `div` with `inert` set on its siblings. It means
  more code, and Esc handling would compete with the shortcuts' Esc.

### 2. Cards are A8 at a scale fitted to the window

- **Scale:** k = clamp((innerHeight − 160) / 74, 3, 4.2) CSS px per mm, so
  a card is 52k × 74k (156 × 222 at the minimum, 218 × 311 at most).
- **Style:** the desk style's ivory, with the double brass rule from
  `deco.module.css`.
- **Text:** each card's index ("01 · A4") is an engraved label: the display
  face in capitals, letter-spaced 0.12em. The title and body are in the
  app's sans face, per the desk-style spec.
- **The pile:** the dealt cards fan to the left, and the rest are stacked
  behind with 3 px offsets.
- **Motion:** a 240 ms CSS transition on `transform`, with a curve that
  overshoots once (`cubic-bezier(0.2, 1.15, 0.3, 1)`).
  `prefers-reduced-motion` turns the transition off.
- **Rejected:** `SpringValue`. The deck moves in discrete steps, so CSS is
  enough, and it costs no frame loop.

### 3. The guide's model is pure

`components/workbench/demo-guide.ts` covers the following:

- **Signals:** `GuideSignals { read, changes, sealed, postmark, nextSession }`.
  Each is monotonic and only turns from false to true.
- **The step:** `guideStep(signals)` returns the index after the last signal
  that is true, from 0 for "Read the draft" to 5 for "That's the loop". A
  later step that's done carries the earlier ones with it.
- **What gets lit:** `guideTarget(step)` returns the `LetterViewControl` to
  light (`showChanges`, `seal`, `postmark`, or `nextSession`), or null for
  steps 0 and 5.

Tests cover each scenario in The guide.

### 4. Signals come from the Workbench, in the demo only

The Workbench keeps `GuideSignals` in state. The state starts fresh on each
mount, so Start over resets it by remounting.

| Signal | Set when |
| --- | --- |
| `read` | I've read it on the guide |
| `changes` | Show changes turns on in the letter view |
| `sealed` | The demo's draft letter has a postmark (its state is no longer Draft) |
| `postmark` | `openPostmark` runs |
| `nextSession` | `openNextSession` runs |

`LetterLine` gains `lit?: LetterViewControl | null`. The matching button
gets `data-guide-lit`, and `aria-describedby` points at the guide's step
text.

### 5. Where the guide sits

`DemoGuide` renders inside the desk frame, next to the lens.

- **The card:** an A8 at 2.4 px/mm, 125 × 178 CSS px.
- **Placement:** its box is placed 16 px from the frame's bottom-left, then
  tested against each sheet's page, from `pageBounds()` (decision 9). The
  test is across the desk's whole height, since the pages scroll past the
  corner. If the card would reach across a page, the guide shows as its tab:
  one line, 28 px tall, naming the step ("Guide · 2 of 5 · See what
  changed"), with I've read it or Replay intro beside it when the step has
  one. The test reruns on a `ResizeObserver` and on window resize.
- **Rejected:** testing against each `.sheet-col`. In 3D, the sheet element
  fills its column and draws the paper smaller inside it, so the columns
  cover the desk and the card would never fit.
- **Hide:** folds the card into the tab, and the tab opens it again.
- **Visibility:** it renders only while the letter view is showing, and its
  step lives in the Workbench, so going to the workbench and back keeps it.
- **Announcements:** the step text is an `aria-live="polite"` region, so a
  new step is announced. When the deck closes, focus moves to the guide's
  card, or to the tab.

### 6. The lit button

- **Style:** `.letter-line .btn[data-guide-lit]` gets a brass ring of
  `--a4-deco-brass` and a glow that pulses every 1.6 s.
- **Reduced motion:** the glow holds still.
- **Unlit:** the ring moves off a button as soon as its step is done.

### 7. Memory only

- **The flag:** `demo-workspace.ts` gains `introSeen()` and
  `markIntroSeen()` in module state, beside the visit time.
- **Showing the deck:** the Workbench opens the deck on mount when the
  session is a demo and the flag is unset, and it sets the flag when the deck
  closes.
- **Start over and reload:** Start over keeps the module, so the deck stays
  closed. A reload resets the module, so the deck opens again.

### 8. Copy

`components/walkthrough-copy.ts` holds the six cards (index label, title,
body) and the six guide steps (title, body, and button). The copy as
proposed is:

| # | Label | Title | Body |
| --- | --- | --- | --- |
| 1 | A4 | One page of context | A4 is the page an agent works from: 80 columns by 60 rows, about a thousand tokens. A person can read it in two minutes. |
| 2 | Letters | Every session ends with a letter | At the end of a session, the agent writes one page: where things stand, what changed, and what's next. |
| 3 | The seal | A person reads, then seals | You accept the letter, or return it with a reason. A seal records that someone read it and decided, nothing more. |
| 4 | Delivery | The next session starts here | Only accepted letters are delivered. The next session begins from the newest one. |
| 5 | This demo | sample-service | Four letters on one task: returned, a broken seal, accepted, and today's draft. Nothing here is saved or sent. |
| 6 | Your turn | Review today's draft | It's open beside the letter accepted the day before. A guide card will light each step as you go. |

The guide's steps are these:
1. **Read the draft:** "Slow down on a mark at the draft's right edge, or
   press Ctrl+. on a line, to read it large."
2. **See what changed:** "Choose Show changes to mark each line that differs
   from the accepted letter."
3. **Seal it:** "Choose Seal… and accept the draft, or return it with a
   reason."
4. **Read the postmark:** "Postmark… shows what your seal recorded: the
   digest, your verdict, and when."
5. **Meet the next session:** "Next session… shows what the next agent
   receives."
6. **That's the loop:** "Start over to try returning a letter, or open the
   Workbench to write your own."

The copy's tests check that each body is at most 30 words, that every string
is in sentence case, and that none of the demo's banned words appear (truth,
trust, score, verified).

### 9. The element reports its page's box

`<a4-sheet>` gains `pageBounds()`, the page's box in client coordinates:
- **Flat:** the painted page's box, from the flat view's scale.
- **3D:** a pure `ndcBounds(camera, positions)` in `camera.ts` projects the
  posed paper's vertices; the renderer builds the camera from the canvas's
  current size, so the box is right even before the next frame, and maps the
  result to client coordinates. Null before the renderer has drawn.
- **Rejected:** the guide repeating the camera's framing math. It would
  break silently whenever the camera's fit changes.

## Risks / Trade-offs

- **On a typical laptop, the desk beside two sheets is only about 130 px
  wide**, so the 125 px card may not fit. → It falls back to the tab, which
  still names the step. The button stays lit either way, so the guide works
  in either form.
- **Step 1 depends on the line focus.** → If `add-focus-lens` were reverted,
  the copy would mention a feature that's gone. That change lands first, and
  this change's tasks check the copy against what ships.
- **A visitor who reloads sees the deck every time.** → Skip and Esc take
  one keystroke, and the demo storing nothing is a promise worth keeping.
- **A modal dialog over the arrival** delays the first look at the letters
  by a few seconds. → The draft is already open beneath the dimmed desk, so
  closing the deck shows it at once.

## Migration Plan

This ships in one deploy and has no stored data. Rolling back means
reverting the commit, which brings back the demo with no walkthrough.
