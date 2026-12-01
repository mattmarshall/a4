# Design

## Context

See proposal.md for why. What shapes the approach:

- **One painter, two renderings.** `paintPage` in `lib/render/paint/page.ts`
  draws the page into a 2D canvas: in Flat, that canvas is the visible sheet;
  in 3D, it's the paper's texture. Anything drawn there appears in both.
  - Today's last two layers are `paintRulers` and `paintInkGauge`
    (`rules.ts`). The gauge is gray, darker when a row is 85% full, and red
    past the page.
- **The element already takes per-cell data.**
  - `setPlane(name, plane)` carries the text it was computed for, and the
    element paints it only while its value equals that text.
  - `lens="model:<name>"` shows a plane.
  - Marks and highlights follow the same rule, keyed by text.
- **Pointer to page.**
  - In 3D, `paper-view.ts` already turns a pointer into page millimeters
    through `renderer.pick()`, and the renderer holds `viewProj`, so a mark's
    corners can be projected back to the screen.
  - In Flat, the canvas maps millimeters to pixels by the zoom.
- **What a line already knows.**
  - The analysis gives every line its kind (`classifyLines`), the page's
    term counts (`termStats`), and token estimates (`tokens.ts`).
    Duplicate lines are counted in `measure`.
  - The semantic plugin's findings name similar pairs by text span
    (`useModelLens`, filtered by `SEMANTIC_NAMES.findings.similar`), with
    `RESTATE_SIMILARITY` at 0.85.
  - Changes come from `changedRows` in `lib/desk/changes.ts`.
- **Lenses today.**
  - The top bar holds five lens buttons and a button per model plane.
  - The `lens` setting stores the chosen one.
  - The Models panel can also show a plugin's plane ("Show on the page").
- **The GPU.** `A4SheetElement.gpu` provides one shared WebGPU device.
  - 3D sheets render on demand, not in a loop.
  - The letter fold is the one animation, and it runs on a timer that
    stops.
- **Fonts.** `app/layout.tsx` loads IBM Plex through `next/font/google`,
  which vinext self-hosts at build time under `/_next/static/_vinext_fonts`.

## Goals / Non-Goals

**Goals:**
- Models and analyzers produce numbers per row. One fixed drawing step in
  the painter turns them into marks, so the visual vocabulary stays stable
  and learnable.
- Keep the element generic. It draws the colors and findings it's given;
  the app decides what a stack means.
- Keep the reel off the first load, and the select always usable.
- Write the art deco style down once, as tokens and rules, and use it for
  everything this change draws.

**Non-Goals:**
- A shader just for the marks, or marks rendered by a model.
- Restyling the rest of the workbench.
- Changing a plugin's contract (`a4.v1` model messages).

## Decisions

**1. A pure row readout, then a stack mapping.**
- `lib/analysis/readout.ts` exports
  `rowReadout(text, spec, { semantic?, reference? })`. For each visual row it
  returns:
  - the line index, fill, and kind;
  - estimated tokens and characters per token;
  - repeated terms with their page counts;
  - the duplicate's row, if any;
  - `restates: { row, similarity } | null`, from the semantic findings'
    spans;
  - `changed: boolean | null`, null with no reference;
  - findings: warning or note, each with its kind and words.
- `marksFor(readout, stack)` maps it to `{ color, finding }` per row, plus
  the page mark, using the thresholds in the spec. It's pure and tested per
  stack, so the spec's numbers live in one place.
- *Alternative: compute stacks in the element.* The element would need the
  semantic findings and the reference text, and would grow a meaning it
  can't explain in a card.

**2. Element: `setMarks`, the `marks` and `lens-row` attributes,
`setHighlights`, and `a4-mark`.**
- **`setMarks({ text, rows, page })`:**
  - `rows` has one entry per row of the text's grid
    (`max(page rows, rows laid out)`, as planes use), each
    `{ color, finding: 0 | 1 | 2, ring?: boolean }`.
  - A wrong count throws a RangeError.
  - Marks are stored like planes, and dropped from painting when the value
    differs from their text.
- **The painter:** `paintInkGauge` becomes `paintMarks`.
  - The length is the fill, as now.
  - The color comes from the marks, or the gauge's gray with none set, and
    rows past the page take the overflow color.
  - A finding adds a lozenge: a 45° square, brass for a warning, gray for
    a note.
  - `muted` draws every mark and lozenge in pewter at 45% alpha, and
    `hidden` skips the rows.
  - The page mark is drawn in the top margin over the marks' column.
- **`lens-row`:** limits the lens's character styles (and a model plane)
  to one row. `charStyles` and `paintPlane` read it, and other rows paint as
  Ink. A card's preview sets `lens-row` with the stack's lens; showing the
  stack on the page clears it.
- **`setHighlights(text, ranges)`:** paints a brass wash under the glyphs,
  after the bands and the plane, so it shows in any lens.
- **`a4-mark`:**
  - **Hit-testing:** Flat hit-tests in millimeters from the canvas's
    rectangle and zoom; 3D uses `pick()`. Both test the mark column (from
    the text's right edge to the lozenge) and the page mark's box.
  - **Dispatch:** only when the target changes, with
    `{ target: "row" | "page" | null, row, bounds }`.
  - **Bounds:** in Flat, the mark's exact box. In 3D, a small box around
    the pointer: projecting the mark back through the paper's curl and fold
    would duplicate `pick()`'s maths, and the card only needs to sit beside
    it. `markAt(x, y, spec, rows)` in `rules.ts` is the one hit-test, in
    millimeters, for both renderings.
  - **Hidden:** with `marks="hidden"`, only the page mark is hit-tested.
- *Alternative: an HTML overlay of buttons over the margin.* It can't follow
  the 3D paper's tilt and curl, and it would double the marks' focus order.
  Keyboard access goes through Ctrl+. instead (Decision 4).

**3. App state: three settings, and one read of the old lens.**
- `SETTINGS.marginStack` (shape, cost, repetition, or changes; default
  shape), `SETTINGS.markers` (shown, muted, or hidden), and
  `SETTINGS.stackOnPage` (a flag).
- **The sheet's lens:** Ink, unless the stack is shown on the page, then:
  - Structure for Shape, Tokens for Cost, Repetition for Repetition;
  - `model:changes` for Changes, the plane the letter view already builds.

  A model lens chosen in the Models panel overrides it until hidden.
- **The old setting:** on first load, when `marginStack` is unset and the
  old `lens` setting isn't Ink, it's mapped once and `stackOnPage` is turned
  on:
  - Structure becomes Shape;
  - Syntax or Tokens becomes Cost;
  - Repetition becomes Repetition.
- **The letter view** overrides the stack (Changes with a letter before,
  Shape otherwise), and shows Shown as muted.

**4. Cards are HTML, placed by the event.**
- `RowCard` and `PageCard` are React components. Each sits left of the
  event's `bounds`, clamped to the window, at the popover layer.
- **Staying open:** a card stays open while the pointer is over the marks
  or the card, with a 150 ms grace period between them. Esc closes it.
- **Ctrl+.:** `useShortcuts` opens the caret row's card. `A4SheetHandle`
  gains `caretOffset()` and `markBounds(row)`. The row comes from
  `layoutRows`, and the bounds from the element's `markBounds`: exact in
  Flat, and in 3D the sheet's right edge at the row's height.
- **Actions:**
  - **Go to row N** opens row N's card, and outlines the source row: its
    mark entry carries `ring: true`, and the painter draws a brass ring
    around that mark.
  - **Mark "term"** calls `setHighlights` with the term's ranges, until it's
    unmarked or the text changes.
  - **Show on the page** toggles `stackOnPage`.
- **Copy:** the words live in `components/margin-copy.ts`, with tests: the
  readings per stack, the finding sentences, and the page card's lines.

**5. The reel: a WebGPU cylinder with a 2D twin, behind a native select.**
- `components/workbench/MarginReel.tsx` renders the "Margin shows" select,
  the Markers select, and a canvas for the reel (`aria-hidden`).
  - The selects are the source of truth.
  - The reel reports a chosen stack by setting the select's value and
    dispatching `change`, so there's one path.
- **Placement:** the controls sit at the desk's bottom left, which is empty
  in the workbench. At the top left, the reel (72 px tall) covered the sheet
  captions and the Letters demo's note. The lens legend moves up above them.
- **The renderer** is in `lib/render/reel/` (`index.ts`, `scene.ts`,
  `shader.ts`, `labels.ts`, `motion.ts`, `fallback.ts`). It loads with a
  dynamic import, and joins `scripts/check-bundle.ts`'s `LAZY_MODULES`.
- **Geometry:**
  - a cylinder of 8 faces (the four names twice), so the reel's angle wraps
    endlessly modulo 360°;
  - a knurled knob on the right end: a cylinder with 48 ridges in the
    normals;
  - a stepped brass bezel framing a window that shows about 1.6 faces.
- **Materials:**
  - GGX specular with a single lamp from the sheet's `light` azimuth, plus a
    soft ambient;
  - polished brass on the knob and bezel, black lacquer on the drum, and
    ivory names.
  - The names are baked into a label atlas once the display face has loaded
    (`document.fonts.load`).
- **Motion:** a damped spring on the reel's angle, tuned to settle within
  250 ms with at most one overshoot, and replaced by a direct move under
  `prefers-reduced-motion`. Frames render only while the spring moves, or
  while the pointer drags.
- **Input:**
  - a vertical drag on the drum or the knob turns the drum by the drag's
    distance, one name per face height;
  - the wheel turns it by each event's own `deltaY` in pixels (line-mode
    deltas scaled by 16 px), applied on the frame it arrives. So the reel
    spins at the wheel's speed, and a trackpad's momentum carries it. When
    no wheel event has come for 120 ms, the spring settles it on the nearest
    name;
  - a click on the name above or below rolls one name through the spring.
- **Staying out of the way:**
  - The reel adds no momentum of its own. When input stops, it only
    settles on the nearest name.
  - It reports a stack to the select only at rest, so the marks repaint
    once per turn, not once per name passed.
  - It calls `preventDefault` on a wheel event only when the gesture began
    over it: when the last wheel event anywhere was 300 ms ago or more, or
    was already over the reel. A desk scroll passing over it scrolls on.
- **Fallback:** without WebGPU, or if the renderer fails, `fallback.ts`
  draws the same reel in Canvas 2D: each face as an ivory-on-lacquer band,
  foreshortened by the cosine of its angle, with brass bezel strokes. If even
  that can't load, the selects stand alone.
- *Alternative: CSS 3D transforms.* They're cheaper, but can't light brass
  from the lamp or knurl the knob convincingly, which is the point of the
  object. They stay possible for the fallback if Canvas 2D proves heavier.

**6. The desk style as tokens and one module.**
- **Tokens:** `PALETTE.deco` in `lib/render/palette.ts` holds lacquer,
  brass light, mid, and dark, ivory, the highlight, and the data colors. The
  Vite plugin that already writes the palette into `app/globals.css` makes
  them `--a4-deco-*` custom properties, and the palette test already forbids
  copying a palette color anywhere else.
- **Palette tests** (`palette.test.ts`, which already checks the lens heat)
  assert:
  - each deco color is generated once, as `--a4-deco-<name>`;
  - each data color but pewter has a contrast ratio of at least 3:1 against
    `PALETTE.paper`.
- **Ornament:** stepped corners are a `clip-path` polygon. The double brass
  rule is two `box-shadow` rings with the surface color between. Lozenges
  are rotated squares in the painter and CSS, and chevrons mark Go to row.
  These live in `components/deco.module.css`.
- **Type:** the display face is Josefin Sans 600, through `next/font/google`
  like IBM Plex, so it's self-hosted. It's used only for engraved labels,
  with `text-transform: uppercase` and 0.1em tracking.

**7. Changes without a letter.**
- **The reference:** the letter before an opened letter (the letter view, or
  Compare from `openLetter`), else the other slot in Compare, else none.
- **Computing it:** `changedRows` runs once per text pair, memoized as in
  the letter view.

## Risks / Trade-offs

- [A second WebGPU canvas costs memory and battery] → It shares the device,
  renders only while moving, and is small (about 160 × 90 CSS px).
- [Engraved labels render before the face loads] → The atlas is baked after
  `document.fonts.load`. Until then, the reel shows the 2D fallback's
  labels.
- [Jewel colors are hard to tell apart for some readers] → Length and the
  lozenge carry the key facts, the colors differ in lightness, and each card
  names its reading in words.
- [Ctrl+. is taken on some setups] → It's handled only while the sheet has
  focus, and the card is also reachable by hover. The key is named in one
  place, if it needs to change.
- [Dropping the lens tabs hides the Syntax lens in the workbench] → Cost's
  cards count syntax characters, and the element keeps the lens. If it's
  missed, Cost's page view can add syntax in the accent color.
- [3D hover bounds are approximate] → In 3D the box surrounds the pointer,
  which is on the mark, and the card only needs to sit beside it.

## Migration Plan

- The old `lens` setting maps to a stack once (Decision 3), and the rest of
  the settings are new, with defaults.
- The element's existing attributes and methods are unchanged, and sheets
  with no marks set draw the gray gauge as before.
- Rollback is reverting the commit. New settings left behind are ignored,
  and the old `lens` setting is still stored.

## Open Questions

- The display face. Josefin Sans is the default. If it reads too light on
  the reel, Federo or Limelight (both OFL) can replace it without changing
  the specs.
