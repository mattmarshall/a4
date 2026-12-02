# Spec Delta

## MODIFIED Requirements

### Requirement: The control budget
Besides the sheets, their captions, and the Letters demo's walkthrough cards
(letters-demo spec), the letter view SHALL show at most 7 controls at once,
counting every button and link, including any notice above the sheets.

#### Scenario: A draft in the Letters demo
- **WHEN** the Letters demo opens on its draft
- **THEN** the letter view shows 6 controls: Letters, Workbench, Show changes, Seal…, Start over, and Leave the demo

#### Scenario: A sealed letter in the Letters demo
- **GIVEN** the visitor accepted the draft in the Letters demo
- **WHEN** the letter view updates
- **THEN** it shows 7 controls: Letters, Workbench, Show changes, Postmark…, Next session…, Start over, and Leave the demo

#### Scenario: With the guide
- **GIVEN** the Letters demo's guide card is showing "Seal it"
- **WHEN** the controls are counted
- **THEN** the guide's own buttons aren't counted, and the count is 6, as without the guide
