# Spec Delta

## ADDED Requirements

### Requirement: Page bounds
The element SHALL provide `pageBounds()`, which returns the page's box in
client coordinates, or null before the page is first drawn. In flat
rendering, it SHALL be the painted page's box. In 3D, it SHALL be the
smallest box around the paper, as posed and as the sheet's camera sees it at
the element's current size. Calling it SHALL NOT draw or dispatch anything.

#### Scenario: A flat page
- **GIVEN** a flat A4 sheet drawn at 2 CSS px per mm
- **WHEN** script calls `pageBounds()`
- **THEN** it returns a box 420 by 594 CSS px at the painted page's position

#### Scenario: A 3D page facing the reader
- **GIVEN** a 3D A4 sheet with a tilt and turn of 0, in an element wider than the page appears
- **WHEN** script calls `pageBounds()`
- **THEN** the box is centered in the element, narrower than it, and 1.414 times as tall as it is wide, give or take 0.01

#### Scenario: Before the first draw
- **GIVEN** a sheet that hasn't drawn its page yet
- **WHEN** script calls `pageBounds()`
- **THEN** it returns null
