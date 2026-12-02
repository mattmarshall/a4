# Spec Delta

## ADDED Requirements

### Requirement: Foci
The element SHALL provide `setFoci(text, foci)` and `clearFoci()`. Each
focus SHALL name a run of rows of that text's grid and an emphasis, primary
or related; at most one SHALL be primary and at most 3 foci SHALL be given.
The element SHALL lift them, in 3D and flat, while its value equals that
text. Foci outside the grid, or too many, SHALL be rejected.

#### Scenario: Lifting a line
- **GIVEN** a sheet holding ten lines
- **WHEN** script sets a primary focus on row 4 for that text
- **THEN** row 4 lifts off the page as a strip in the active rendering

#### Scenario: Rows outside the grid
- **WHEN** script sets a focus on a row past the text's grid
- **THEN** `setFoci` throws a RangeError and the sheet's foci are unchanged

#### Scenario: Text changed after the foci
- **GIVEN** a sheet with row 4 in focus
- **WHEN** script sets a new value whose row 4 is different
- **THEN** no strip is shown until foci for the new text are set

### Requirement: Strip events
When the primary strip settles, moves, or goes, the element SHALL dispatch a
bubbling, composed `a4-strip` event with the strip's bounds in client
coordinates, or null when there is none. `stripBounds()` SHALL return the
same bounds.

#### Scenario: Placing a caption
- **GIVEN** a 3D sheet
- **WHEN** script sets a primary focus on row 4 and the strip settles
- **THEN** one `a4-strip` event fires whose bounds enclose the strip on screen, and `stripBounds()` returns them

#### Scenario: Clearing
- **GIVEN** row 4 is in focus
- **WHEN** script calls `clearFoci()`
- **THEN** an `a4-strip` event fires with null bounds once the strip is gone
