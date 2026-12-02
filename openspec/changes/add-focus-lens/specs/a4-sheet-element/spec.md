# Spec Delta

## ADDED Requirements

### Requirement: Spotlight
The element SHALL provide `setSpotlight(text, { row, amount })` and
`clearSpotlight()`. While its value equals that text, it SHALL shade the page
at `amount` (0 to 1) of the full shade, leaving `row` unshaded. A fractional
row SHALL place the unshaded band between rows, and a null row SHALL shade
the whole page. It SHALL draw this in 3D and flat. An amount outside 0 to 1,
or a row outside the grid, SHALL be rejected.

#### Scenario: Lighting a row
- **GIVEN** a sheet holding ten lines
- **WHEN** script sets a spotlight on row 4 at amount 1 for that text
- **THEN** every row but row 4 is shaded in the active rendering

#### Scenario: Between rows
- **WHEN** script sets a spotlight on row 4.5 at amount 1
- **THEN** the unshaded band covers the lower half of row 4 and the upper half of row 5

#### Scenario: The whole page
- **WHEN** script sets a spotlight with a null row at amount 0.5
- **THEN** every row is shaded at half the full shade

#### Scenario: Out of range
- **WHEN** script sets a spotlight at amount 1.5
- **THEN** `setSpotlight` throws a RangeError and the shade is unchanged

#### Scenario: Text changed after the spotlight
- **GIVEN** a sheet with a spotlight on row 4
- **WHEN** script sets a new value
- **THEN** no shade is drawn until a spotlight for the new text is set

### Requirement: Painting rows
The element SHALL provide `paintRows(canvas, first, last, cellPx)`, painting
rows `first` to `last` of its value onto `canvas` as the page paints them,
with its lens, highlights, selection, and planes, at `cellPx` CSS px per
cell height and the device's pixel ratio. Rows outside the grid SHALL be
rejected. When what any row paints changes, the element SHALL dispatch one
bubbling, composed `a4-paint` event per frame.

#### Scenario: Painting a line
- **GIVEN** an 80-column sheet whose row 4 holds "Next: merge the guard", on a screen with a pixel ratio of 2
- **WHEN** script calls `paintRows(canvas, 4, 4, 24)`
- **THEN** the canvas is 80 cells wide and 48 px tall, and shows "Next: merge the guard"

#### Scenario: Rows outside the grid
- **WHEN** script paints a row past the text's grid
- **THEN** `paintRows` throws a RangeError and the canvas is unchanged

#### Scenario: Typing
- **WHEN** the person types a character into row 4
- **THEN** one `a4-paint` event fires before the next frame

## REMOVED Requirements

### Requirement: Foci
**Reason**: The app now draws one lens for the whole scene. The element shades the page around a row with Spotlight, and paints rows for the lens with Painting rows.
**Migration**: Replace `setFoci(text, [{ rows: [r, r], emphasis: "primary" }])` with `setSpotlight(text, { row: r, amount: 1 })` plus a lens that calls `paintRows`, and replace `clearFoci()` with `clearSpotlight()`.

### Requirement: Strip events
**Reason**: The element no longer draws a strip, so there is nothing to report.
**Migration**: Drop listeners for `a4-strip` and calls to `stripBounds()`. The page that draws the lens knows its bounds.
