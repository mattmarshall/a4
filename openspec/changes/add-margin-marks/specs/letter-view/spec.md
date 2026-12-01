# Spec Delta

## ADDED Requirements

### Requirement: Marks in the letter view
The letter view SHALL show the row marks and the page mark, with row cards,
but not the reel or the margin selects. Its marks SHALL be in Changes when a
letter is before the opened one, and in Shape otherwise. They SHALL be muted
when Markers is Shown, and hidden when it is Hidden.

#### Scenario: A draft beside the letter before
- **GIVEN** Markers is Shown
- **WHEN** a draft opens in the letter view beside the letter before it
- **THEN** its marks are muted and in Changes, a mark's card opens on hover, and no reel is shown
