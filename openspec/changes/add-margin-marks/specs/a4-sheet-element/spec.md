# Spec Delta

## MODIFIED Requirements

### Requirement: Configuration attributes
The element SHALL read these attributes and re-render when they change:
- `preset`: terminal, pica, elite, or dense.
- `size`: a4, a5, or a6.
- `lens`: ink, syntax, repetition, structure, tokens, or `model:<name>`.
- `render`: 3d, flat, or auto.
- `fold-bottom`, `fold-top`, and `curl`: 0 to 1.
- `tilt`: 0 to 65 degrees.
- `turn`: −180 to 180 degrees.
- `light`: azimuth in degrees.
- `zoom`: CSS pixels per millimeter, or "fit".
- `grid`: a boolean.
- `marks`: shown, muted, or hidden.
- `lens-row`: a row index, to apply the lens to that row alone.

Invalid values SHALL fall back to the defaults.

#### Scenario: Changing the lens
- **WHEN** script sets `lens="syntax"` on a sheet showing JSON
- **THEN** the sheet repaints with syntax characters emphasized

#### Scenario: Folding the paper to A5
- **WHEN** script sets `size="a5"` on a Terminal sheet
- **THEN** the sheet re-renders as a 148 by 210 mm page with a 56 by 42 grid

#### Scenario: Muting the marks
- **WHEN** script sets `marks="muted"` on a sheet with row marks
- **THEN** the marks repaint gray at 45% opacity, keeping their lengths

#### Scenario: A lens on one row
- **WHEN** script sets `lens="tokens"` and `lens-row="10"`
- **THEN** only the eleventh row shows token boundaries, and every other row paints in Ink

## ADDED Requirements

### Requirement: Row marks
The element SHALL provide `setMarks(marks)` and `clearMarks()`. Marks SHALL
carry the text they describe, a color and a finding (none, note, or warning)
for each row of that text's grid, and an optional page mark. The element
SHALL draw them in 3D and flat while its value equals their text, and the
gray gauge otherwise. Marks with the wrong row count SHALL be rejected.

#### Scenario: Setting marks
- **GIVEN** a sheet holding three lines
- **WHEN** script sets marks for that text, with row 2 colored jade and a warning on row 3
- **THEN** row 2's bar is jade, and row 3 shows a brass lozenge

#### Scenario: The wrong row count
- **WHEN** script sets marks with fewer rows than their text's grid
- **THEN** `setMarks` throws a RangeError and the sheet's marks are unchanged

#### Scenario: Text changed after the marks
- **GIVEN** a sheet showing row marks
- **WHEN** the user types a character
- **THEN** the sheet paints the gray gauge until marks for the new text are set

### Requirement: Mark events
When the pointer reaches a row's mark or the page mark, in either rendering,
the element SHALL dispatch a bubbling, composed `a4-mark` event with the row
index, or "page", and the mark's bounds in client coordinates. Leaving the
marks SHALL dispatch one with no target. With `marks="hidden"`, only the
page mark SHALL dispatch.

#### Scenario: Hovering a mark on the 3D sheet
- **GIVEN** a 3D sheet at a tilt of 32°
- **WHEN** the pointer moves onto the sixth row's mark
- **THEN** one `a4-mark` event fires with row index 5, and its bounds enclose the pointer

#### Scenario: Hidden marks
- **GIVEN** `marks="hidden"`
- **WHEN** the pointer moves along the right margin and then onto the page mark
- **THEN** only the page mark dispatches an `a4-mark` event

### Requirement: Highlights
The element SHALL provide `setHighlights(text, ranges)` and
`clearHighlights()`. It SHALL paint each range of the text in the desk
style's highlight, under the glyphs and in any lens, in 3D and flat, while
its value equals that text.

#### Scenario: Marking a word
- **GIVEN** a sheet holding "rollout one, rollout two"
- **WHEN** script highlights the two ranges of "rollout" for that text
- **THEN** both words show the highlight in the active rendering, and the lens is unchanged
