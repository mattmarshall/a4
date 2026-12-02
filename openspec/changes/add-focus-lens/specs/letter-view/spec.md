# Spec Delta

## MODIFIED Requirements

### Requirement: Marks in the letter view
The letter view SHALL show the row marks and the page mark, with the line
focus's lens and its readouts (line-focus spec), but not the reel or the
margin selects. Its marks SHALL be in Changes when a letter is before the
opened one, and in Shape otherwise. They SHALL be muted when Markers is
Shown, and hidden when it is Hidden.

#### Scenario: A draft beside the letter before
- **GIVEN** Markers is Shown
- **WHEN** a draft opens in the letter view beside the letter before it
- **THEN** its marks are muted and in Changes, slowing on a mark brings its line into the lens with its readout, no card opens over the text, and no reel is shown
