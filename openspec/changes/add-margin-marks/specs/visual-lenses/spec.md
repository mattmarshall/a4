# Spec Delta

## MODIFIED Requirements

### Requirement: One active lens
The system SHALL offer the lenses Ink, Syntax, Repetition, Structure, and
Tokens, plus one model lens for each plane a Score plugin has produced for the
page. Exactly one lens SHALL be active at a time, with Ink as the default.
Lenses SHALL change only presentation, never the page text. In the workbench,
the margin stack chooses the lens when shown on the page, and a model lens is
chosen from the Models panel.

#### Scenario: Switching lenses keeps the text
- **WHEN** the user shows Cost on the page and then hides it from the page
- **THEN** the page text is unchanged and editing continues to work throughout

#### Scenario: Choosing a model lens
- **GIVEN** the Semantic repetition plugin has scored the page
- **WHEN** the user chooses Show on the page for it in the Models panel
- **THEN** it replaces the previous lens, and the page text is unchanged

### Requirement: Margin ink gauge
The right margin SHALL show, for every used row, a mark whose length is that
row's non-whitespace characters divided by the column count, aligned with the
row, in every lens. Its color SHALL come from the row marks set on the sheet,
and SHALL be the gauge's gray when none are set.

#### Scenario: Full and empty rows
- **WHEN** row 1 holds 80 non-whitespace characters and row 2 is blank
- **THEN** the gauge for row 1 is full length and row 2 has no bar

#### Scenario: No marks set
- **GIVEN** an `<a4-sheet>` with no row marks set
- **WHEN** it paints a page
- **THEN** every used row's bar is gray
