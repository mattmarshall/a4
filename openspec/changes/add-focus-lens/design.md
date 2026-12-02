# Design

## Context

`add-line-focus` (archived 2026-12-01) put the focus inside each
`<a4-sheet>`.

- **App to element.** The app hands each sheet a set of foci (`setFoci`).
- **Lifting.** The element lifts each focus as a strip, a 3D quad drawn by a
  focus pass in the paper renderer, or a 2D layer when the sheet is flat.
- **Placement.** A layout algorithm puts each strip above or below its slot.
- **The caption.** The element reports the primary strip's bounds through
  `a4-strip`, so the app can place the row card next to it as a caption.
- **Motion.** Each strip rises and sinks on its own spring (`Lifts`).
- **The pause.** The Workbench decides what's in focus with a fixed pause
  machine (`hoverStep`: 200, 100, and 150 ms).

The lens can't live in an element: there's one lens for the whole scene, and
in Compare it spans both sheets. The prototype that settled the design
showed the following:
- the lens drawn as page-level DOM;
- rows that scroll through it on a critically damped spring;
- neighbors blurred row by row as they scroll;
- a shade with a lit slot;
- an intent model driven by the pointer's speed;
- scrolling with a wheel or trackpad, with settling.

This design moves that into the app and the element.

## Goals / Non-Goals

**Goals:**
- One motion source. The lens owns every spring, and the sheets only draw
  what the lens tells them, each frame while something moves.
- No repaint while the focus moves. Rows are painted once and then moved,
  blurred, and faded by the compositor.
- Every number in the specs lives in one module, where a test can find it.
- Nothing draws a frame at rest.

**Non-Goals:**
- Keeping `setFoci` as a compatibility shim. The element's API breaks, and
  the README says so.
- Blurring each pixel by its own distance from the center (see Decision 3).

## Decisions

### 1. The lens is the app's; the element keeps the page-level parts

The lens is a new `FocusLens` component on the desk, which is the scene. The
element provides only what needs its page:
- **`setSpotlight(text, { row, amount })`:** shades the page around a
  fractional row, at an amount from 0 to 1.
- **`paintRows(canvas, first, last, cellPx)`:** paints rows with the sheet's
  own painter, so the lens's lines carry the same lens, highlights,
  selection, and planes as the page.
- **`a4-paint`:** fires at most once per frame when what the rows paint
  changes, so the lens knows to repaint.

**Alternatives considered:**
- *Keep the lens inside the element and let it draw outside its own box.* It
  can't span two sheets in Compare.
- *Render the lens in a third WebGPU canvas.* It's square to the screen, so
  the GPU scene adds nothing, and it would bring a second device and
  pipeline.

### 2. Geometry: a fixed band

The band is measured against the visible part of the desk frame, its
scrolled box clipped to the window:
- **Position:** centered vertically in that box.
- **Width:** W = the box's width − 32 px.
- **Cell width:** cw = W / (cols + 8). The 8 extra columns are two gutters of
  4 cells each: on the left, the row number in 3 cells plus a 1-cell gap; on
  the right, the line's mark.
- **Cell height:** ch = cw × (the page's cellH / cellW).
- **Row pitch:** 1.5 × ch.
- **Lines:** three pitches.
- **Readout rail:** under the lines, two text lines of 13 px with 8 px
  padding, behind a brass hairline.

Every line uses the same cw, so a short line keeps an 80-column line's cell
size.

### 3. Rows are canvases, moved by the compositor

`FocusLens` keeps five row canvases, for rows −2 to +2 around the scroll
position:
- **Painting:** each canvas is painted with `paintRows` once for its row and
  `cellPx = ch`, and is repainted only on `a4-paint`, on a resize, or when
  the row it holds changes.
- **Each frame:** each canvas gets a `translateY` for its offset, a
  `filter: blur(2.6 px × |d|)`, and an `opacity` of 1 − 0.32 × |d|, where d
  is its distance in rows from the scroll position.
- **The track:** a vertical mask fades the outer rows into the lens's edges.

**Alternatives considered:**
- *A shader blur that grows with distance, using a mip level per pixel.* It
  looks better on tall blocks, but the lens shows only three lines, and the
  blur it adds per row looks the same once the rows move.

### 4. The spotlight in the renderers

- **3D:** the `brass` vec4f in the uniform block (offset 36) becomes
  `shade`, holding amount, y0, y1, and edge, all in paper mm:
  - **The band:** y0 and y1 are the band's top and bottom, at
    marginY + row × cellH and cellH below it.
  - **The edge:** 0.3 mm.
  - **The paper fragment shader** darkens the lit color by 0.47 × amount
    outside [y0, y1], with a smoothstep across the edge, so the band lies on
    the paper through any tilt, turn, or curl.
  - **When the spotlight changes,** only the uniforms are written and one
    frame is drawn. The page texture isn't repainted.
- **Flat:** `FlatView` gains a shade layer over the page canvas, an element
  with a `mask-image` gradient that leaves the band clear. It's hidden in
  print.
- **The desk:** an overlay in `FocusLens`, placed under the sheets and over
  the desk's background, at 0.33 × amount.

### 5. Motion

`SpringValue` (`lib/render/motion/spring.ts`) gains a critically damped
mode, `{ response }`, alongside its current stiffness and damping, which the
reel keeps. It's exported from `lib/render`.

`FocusLens` runs these springs:

| Spring | Response | Drives |
| --- | --- | --- |
| Engagement E | 0.22 s in, 0.16 s out | The lens's opacity; its scale, 0.985 + 0.015 E; a blur on the lens as a whole while it fades, (1 − E) × 5 px; and the spotlight's amount on every sheet |
| Scroll position P | 0.15 s, or 0.08 s while the wheel drives it | The rows' offsets, and the spotlight's row on the focused sheet |
| Sheet switch S | 0.16 s | The track's opacity, starting from 0.2 when the focus changes sheet |

- **Rest:** each spring rests within 0.01 of its target, moving slower than
  0.5 a second. At those responses, a fade in rests within 250 ms, a fade
  out within 200 ms, and a scroll of 8 rows within 250 ms.
- **Frames:** the rAF loop runs only while a spring is moving.
- **The sheets:** on each frame the loop calls `setSpotlight` on each sheet,
  so a sheet draws only while the lens moves.
- **Reduced motion:** every spring jumps.

### 6. The pointer's intent, as a pure state machine

`components/workbench/line-focus.ts` replaces `hoverStep` with
`intentStep(state, event, now)` and a constant, `INTENT`:

| Constant | Value |
| --- | --- |
| calm | 0.35 px/ms |
| hold | 70 ms |
| hysteresis | 0.22 of a row |
| grace | 240 ms |
| warm | 700 ms |

- **States:** resting, watching, focused (from the pointer, from the keys,
  or from the keys with the pointer showing another row), and leaving.
- **Events:** a pointer sample (x, y, t); a mark (row, its fraction within
  the row, or none); entering or leaving the lens; a tick; and the keys.
- **Speed:** an exponential moving average with a 35 ms time constant. With
  no sample for 40 ms, it decays with the same time constant.
- **Samples:** come from `pointermove` on the desk. Rows and fractions come
  from `a4-mark` bounds.
- **React:** `useLineFocus` keeps the machine in a ref and sets React state
  only when the line in focus changes. Timers and frames run only while it's
  watching or leaving.

### 7. Scrolling

`FocusLens` takes `wheel` events with a non-passive listener, only while E
is above 0.5. Its pointer events are off otherwise, so the marks under the
band work while nothing is in focus. The pure `wheelStep` in
`line-focus.ts` decides each event:
- **A notch** is any event with a `deltaMode` other than 0, or with an
  integer |deltaY| of 50 or more. It steps to the next row with text.
- **Otherwise the scroll is continuous.** The position moves by
  deltaY / pitch. Past the first or last row with text it moves at 30%, and
  it's clamped at 0.8 row past either end.
- **Settling:** 140 ms after the last event, the position settles on the
  nearest row with text in the direction of travel. A gesture that traveled
  less than half a row steps one row in its direction, so a light trackpad
  nudge or a slow mouse still moves.
- **Zoom:** Ctrl with the wheel passes through, so zooming still works.

While the wheel drives the position, the lens tells `useLineFocus` the row
nearest its center only when that row changes, so React doesn't re-render
on every event. That row moves the page's lit slot and the readout.

Scrolling never moves the caret. Alt+N and Alt+P step from the row in focus,
so after scrolling they continue from the lens.

### 8. The readout rail

`MarginCards`' `RowCard` is split:
- **`RowReadout`:** the heading, the readings, the findings, and the
  actions, with no frame or placement.
- **`FocusLens`** renders `RowReadout` in two lines:
  - **First line:** the heading and the first reading.
  - **Second line:** the findings, each a lozenge and its sentence, or the
    remaining readings when there are none.
  - **Actions:** at the right, as the existing outline buttons.
  - **Overflow:** ends in an ellipsis, with no tooltip.
- **`PageCard`** is unchanged.

**Go to row N:**
- It rings the restating row through `ringRow`, then moves the focus.
- From the keys, the caret moves.
- From the pointer, only the focus moves.

### 9. Removed code

- **Rendering:**
  - `lib/render/focus/` (`layout.ts`, `lift.ts`, `scene.ts`, and their
    tests).
  - `lib/render/element/strips.ts` and `flat-focus.ts`, with their tests.
  - The renderer's focus pipelines, buffer, strip textures, `slotQuad`,
    `setStrips`, and `pickStrip`.
  - `FOCUS_WGSL`.
- **Painting:**
  - `paintSlots`, `PaintSlot`, `withSlots`, and `PageModel.slots`.
  - `deco.hollow` and `deco.hollowEdge`.
  - The theme's `slot`.
- **The element's API:**
  - The `.focus`, `.focus-faces`, and `.focus-strip` styles.
  - `A4Focus`, `checkFoci`, `a4-strip`, and the strip picking in
    `PaperView`.
- **The Workbench:**
  - In `line-focus.ts`: `relatedRow`, `matchedRow`, `blockRows`, `fociFor`,
    `PAUSE`, `HOVER_IDLE`, and the `block` action.
  - The `foci` and `onStrip` props of `A4Sheet` and `SheetStage`.
- **Kept:**
  - `paintStrip`, renamed `paintRows`, as the painter behind the element's
    method.
  - `lineMatches` and `matchedLines`, which Compare still uses.

## Risks / Trade-offs

- **While the lens is up, it covers the marks under the band**, about eight
  rows' worth on a typical desk. → The rows are reached by scrolling the
  lens, and the marks above and below the band still work. When nothing is
  in focus, the lens takes no pointer events.
- **The lens hides the middle of the page.** → That part is shaded anyway,
  and the lens shows the line and its neighbors at a size that can be read.
- **The heuristics for a mouse wheel against a trackpad can guess wrong**,
  for instance with a Mac mouse that reports small deltas. → A gesture under
  half a row steps one row, and the hand check covers both a trackpad and a
  mouse.
- **Blurring five canvases with CSS on each frame while scrolling.** → The
  blur is GPU-composited and the layers are small. The browser check
  measures frame times, and if they're too slow, the rows are blurred in
  four fixed steps instead.
- **`setSpotlight` on every frame while moving.** → In 3D only the uniforms
  are written; flat changes only a style. At rest nothing is called.
- **Removing related lines drops a visual cue for duplicates.** → The
  readout names the duplicate and offers Go to row.
- **The element's public API breaks.** → The README documents the
  replacement, and the specs give the migration.

## Migration Plan

This ships in one deploy, like every A4 change. No stored data changes: the
Markers setting and the stack keep their keys. Rolling back means reverting
the commit.

## Open Questions

- **The page card** still opens left of the page mark, over the top lines of
  the page. It's outside the focus and out of scope here. A later change can
  move it, perhaps into the same band as the lens, without changing anything
  in this one.
