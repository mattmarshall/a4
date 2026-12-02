# Design

## Context

See proposal.md for why. What shapes the approach:

- **The 3D sheet.** `PaperRenderer` (`lib/render/paper/renderer.ts`) draws
  three passes on demand: the shadow, the contact shadow, then the paper.
  - The paper is deformed on the CPU. `deform(x, y, pose, paper)` gives the
    world point and normal at any paper point, so a row's corners can be
    found on a curled or folded sheet.
  - The camera (`camera.ts`) is a perspective orbit camera. It keeps
    `viewProj`, its inverse, and the eye, and `rayFromNdc` and
    `projectToNdc` map between screen and world.
  - The page texture is painted at a density fitted to the canvas, so an
    enlarged piece of it would blur.
- **One painter, two renderings.** `paintPage` draws the page's layers into
  a 2D canvas: the flat sheet, or the 3D texture. Marks, highlights, and
  `lensRow` all pass through `PageModel`, keyed by the text they describe.
- **The element's pointer.** `#hoverMarks` turns pointer moves into
  `a4-mark` events as the target changes. `markBounds(row)` gives a mark's
  client box. Picking in 3D raycasts only the paper mesh.
- **The workbench's cards.** `useMarginMarks` owns the open card, with a
  150 ms grace period for crossing to the card. `MarginCards` places the
  card beside the mark's bounds. `useShortcuts` binds Ctrl+. to
  `openCaretCard`, which reads the caret through the handle's
  `caretOffset()`.
- **Motion.** The reel's spring (stiffness 2500, damping 70) settles within
  250 ms with at most one overshoot, as the desk style requires. 3D sheets
  draw no frames at rest.
- **Names already taken.** The element dispatches `a4-focus` when it gains
  keyboard focus, and `focus()` is the DOM's. So the element's API speaks
  of foci and strips.

## Goals / Non-Goals

**Goals:**
- Keep the element generic: it lifts the rows it's given. The app decides
  what's in focus, when, and why.
- One geometry for both renderings: decide the strip's rectangle on screen
  first, then draw it in 3D or 2D.
- Raw events stay raw. `a4-mark` still fires as the pointer moves, and the
  pause lives in the app.
- No frames at rest, and no texture repaint for an unchanged strip.

**Non-Goals:**
- A second WebGPU canvas, or a DOM overlay faking 3D over the 3D sheet.
- Column foci. The type leaves room for them, but nothing renders them.
- Changing how the page texture is painted, beyond one new layer for the
  hollow slot.

## Decisions

### 1. The element takes foci keyed by text

```ts
interface A4Focus {
  readonly rows: readonly [first: number, last: number];
  readonly emphasis: "primary" | "related";
}
setFoci(text: string, foci: readonly A4Focus[]): void; // RangeError on bad rows, more than 3, or 2 primaries
clearFoci(): void;
stripBounds(): A4Bounds | null;                         // the primary strip, settled
// event "a4-strip": CustomEvent<A4Bounds | null>
```

- **Keyed by text, like marks and highlights.** A focus from the old text is
  ignored after an edit until the app sets new foci. The app sets new foci
  on every text change, so the strip follows the text by the next paint.
- **A run of rows covers the line, the related line, and the block.** A
  column axis can be added later as another optional field without
  breaking callers.
- **Alternatives:**
  - A `focus-row` attribute, rejected: it can't carry several foci or the
    text they belong to.
  - Separate methods per kind (`setLineFocus`, `setBlockFocus`), rejected:
    the element doesn't need to know the kinds, only the rows and the
    emphasis.

### 2. Geometry on screen first, then lifted into the scene

`stripLayout(slot, canvas, emphasis, others)` is pure and tested in Node.
It returns each strip's screen rectangle:

- **The slot:** the row run's text extent on the page. Its columns run from
  0 to the line's used columns, with a minimum of 8 and the caret's column
  included. In 3D, its four corners come from `deform()` and are projected
  to the screen. In flat, they come from the zoom.
- **Size:** each cell is 1.5 times the slot's on-screen cell height and at
  least 16 CSS px, up to the width of the canvas less 16 px on each side. A
  related strip is 75% of that. A block is scaled down to fit the canvas.
- **Placement:** the strip sits above the slot's top edge with an 8 px gap,
  or below it when it doesn't fit above. It's centered on the slot's
  horizontal middle and clamped into the canvas. A related strip sits
  beside the primary, on the side nearer its own slot, and is pushed clear
  of the primary.
- **3D:** each screen corner is unprojected along its ray to one view depth,
  40 mm nearer the eye than the slot's center. All four corners share that
  depth, so the quad is parallel to the image plane: square to the screen
  however the sheet is posed. It also stands 40 mm off the paper, which
  gives the shadow and the side faces real depth.
- **Flat:** the screen rectangle is used as it is.
- **Alternative:** placing the strip in world space first (a fixed lift
  along the paper's normal, then turning it toward the camera), rejected.
  Its size and placement on screen would then depend on the pose, and the
  rules that keep it readable and on screen would have to be solved
  backward.

### 3. A focus pass in the paper renderer

The renderer draws after the paper pass, in the same render pass, with the
same depth buffer:

- **The strip shadow.** The strip quad is projected along the light onto
  the slot's plane: the plane through the slot's corners. It's blended dark,
  lighter the higher the strip. It reuses `fsShadow`'s falloff and the
  stencil-once rule.
- **The side faces.** Four quads join the slot's corners to the strip's
  corners. They're filled with the palette's brass at about 7% alpha, with
  an edge line at about 18%, blended premultiplied. Depth is tested but not
  written, so the paper hides a face behind a fold, and the faces never hide
  the strip.
- **The strip.** A textured quad lit with `fsPaper`'s key, fill, and sheen,
  using the strip's normal, which faces the eye. So it catches the lamp as
  the paper does, but without the paper's tooth. Brass and lacquer come in
  as uniforms from `PALETTE`, as the reel's do.
- **Data:** one small vertex buffer with up to 3 strips × (4 strip + 16
  face + 4 shadow) vertices, rewritten only when the layout or the lift
  changes. One strip texture per focus.
- **Alternatives:**
  - A separate WebGPU canvas over the sheet, rejected: no shared depth, so
    the side faces couldn't pass behind folds, and the shadow couldn't land
    on the paper.
  - CSS 3D over the canvas, as in the prototype, rejected: it's unlit, and
    it would drift from the GPU's projection.

### 4. The strip is painted, not sampled

`paintStrip(canvas, model, rows, cols, pxPerCell)` runs the page's layers
into a canvas the size of the strip on screen times the pixel ratio (capped
as the texture is). It translates the canvas so the row run's band fills
it, and clips to it.

- The strip shows what the row shows:
  - the lens, including the stack's preview on that row;
  - highlights;
  - the caret and the selection.
- It skips the paper grain, the rulers, and the marks.
- It repaints only when the row run's content, the lens, the selection
  inside it, or its size changes.
- A new layer, `paintSlots`, draws each focused run as a shallow hollow on
  the page, darker at the top edge as an inset shadow. It goes through
  `PageModel.slots`, so it appears in the texture and in flat.

### 5. Flat rendering uses a 2D focus layer

`FlatView` gains a canvas over the page and under the textarea's pointer
layer.

- It draws, in order:
  - the faces, as flat translucent brass quads from the slot's corners to
    the strip's;
  - a soft drop shadow offset away from the lamp's azimuth;
  - the strip canvas from `paintStrip`.
- It's sized to the stage, not the sheet, so a strip can sit over the desk.
- Its pointer events are off, except over a strip.

### 6. Motion: one spring, frames only while moving

- The spring is factored out of `ReelMotion` into
  `lib/render/motion/spring.ts`: stiffness 2500, damping 70, settled when
  the speed and distance are both below a threshold. The reel and the focus
  share it.
- Each strip has a lift `t`, from 0 at its slot to 1 lifted. Corners,
  face alpha, and shadow darkness interpolate along `t`.
- Rising springs `t` to 1. Sinking springs it to 0 and then drops the
  strip. Under reduced motion, `t` jumps.
- The element runs a `requestAnimationFrame` loop only while a strip's `t`
  is moving, as the fold does. While a strip moves, a frame changes only
  the focus buffer, not the page texture.
- When the primary strip settles, the element dispatches `a4-strip` with
  its bounds. It does so again on resize, view, or pose changes. During the
  rise, the caption waits.

### 7. Pressing and hovering through the strip

- In 3D, `PaperView` tests strips before the paper: it does a ray–quad test
  against each lifted quad, nearest first. In flat, it does a rectangle
  test.
- A press on a strip maps to its column and row and calls `select`, so the
  caret lands in the focused line. It doesn't orbit or select underneath.
- `#hoverMarks` keeps priority for the marks column. If the pointer is over
  a strip but inside the marks' x range, as the page maps it, the marks
  still report. That way, scrubbing the margin works under a strip.

### 8. The workbench: `useLineFocus` owns row focus and row cards

- **State:** `{ slot, row, block, source: "pointer" | "keys" }`.
  `useMarginMarks` keeps the page card, the ring, and the marked word. The
  row card is now derived from the focus.
- **The pause** runs off `a4-mark` events:
  - a target change starts a 200 ms timer, or 100 ms if a line is already
    up from the pointer;
  - another change cancels the timer;
  - leaving starts the existing 150 ms grace, which the caption's
    `pointerenter` cancels.
  - The timer is cleared on unmount.
- **Keys focus:** `source: "keys"`. It follows the caret.
  - The element reports no caret event, so the hook listens for `keyup`,
    `pointerup`, and `input` from the sheet, which compose out of its
    shadow root.
  - It reads the handle's `caretOffset()` and maps it to a row with
    `layoutRows`.
  - When the pointer brings a line up, the hook remembers the caret's row,
    and returns to it after the grace.
- **Related foci:**
  - On the same sheet, the readout's `duplicateOf`, or else `closest` at or
    above `RESTATE_SIMILARITY`.
  - In Compare, `matchedLines` maps the row's line to the other sheet's
    line, and that sheet gets a related focus.
- **Block:** the run of rows with text around the caret, found from
  `layoutRows`.
- **Caption:** `MarginCards` places the row card from the latest
  `a4-strip` detail, aligned to the strip's left edge on the side away from
  its slot: above a strip that sits above its slot, below one that sits
  below. (Beneath the strip, as first planned, covered the slot and the
  faces that join them.) The caption waits for the strip to settle.

### 9. Keys

`useShortcuts` gains handlers, all matched by `e.code` so a Mac's Option
layer doesn't change them:

| Keys | When | Does |
| --- | --- | --- |
| Ctrl+. | always | focus the caret's line, or leave it if it's in focus |
| Alt+N / Alt+P | a line is in focus | caret to the next or previous row with text |
| Alt+G, then N or P | a line is in focus | caret to the next or previous row with a finding |
| Alt+H | a line is in focus | widen to the caret's block |
| Ctrl+G, Esc | a line is in focus | leave |

- Moving the caret goes through the handle's `select(start, end)`, keeping
  the caret's column where the target row is long enough. The focus then
  follows from the caret.
- **The Alt+G prefix** waits 1 second for N or P, without modifiers, and
  takes them with `preventDefault`. Any other key cancels it and passes
  through.
- **Esc:** the focus is the innermost thing open, ahead of the page card,
  the pose panel, and focus mode.
- **Outside a focus,** the Alt keys aren't touched, so Option+N then N still
  types ñ.

## Risks / Trade-offs

- **[A Mac dead key may start composing before `keydown` is prevented.]**
  Safari may still start the dead-key composition for Option+N or Option+G.
  → Handle them on `keydown` with `preventDefault()`. Check in Chrome and
  Safari during the apply. If a stray dead key remains in Safari, cancel the
  composition on `compositionstart` while a focus is up. If that fails, keep
  M-n and M-p, and add plain-key fallbacks for findings.
- **[A large strip covers the rows around it.]** Above the slot means
  covering earlier lines. → It never covers the slot itself. The caption
  sits off the strip, and leaving the focus restores the page. The marks
  stay hoverable through the strip (Decision 7).
- **[Perspective near a steep tilt.]** When the slot's center is close to
  the near plane, 40 mm toward the eye might pass it. → Clamp the strip's
  depth to at least 1.2 × the near plane's distance. Its screen size comes
  from layout, not depth, so the clamp changes only the shadow's offset.
- **[Repaint cost while typing in a focused line.]** Every keystroke
  repaints the page texture already. The strip adds one strip-sized paint.
  → Repaint only the strip whose row changed, and test the 3D texture paint
  counter (`__a4TexturePaints`) in development.
- **[Two sources of the card.]** The row card moves from `useMarginMarks` to
  `useLineFocus`. → One owner for row cards after the move. The existing
  card tests move with it, and "Go to row" calls the focus.
- **[Bundle size.]** The focus pass adds shader code and layout to the
  element's chunk. → It's in the element because it shares the renderer
  and its depth buffer. Run `scripts/check-bundle.ts`, and if the budget is
  crossed, raise it with the measured size in the commit.

## Migration Plan

There's no stored data, and no setting changes.
- `<a4-sheet>` gains methods and an event. Existing callers are unaffected.
- **Rollback:** revert the change. Row cards go back to opening on the
  first hover.

## Open Questions

- How dark the slot's hollow and the shadow should be at the default lamp.
  Tune it against the screenshots during the apply. It doesn't change the
  specs.
