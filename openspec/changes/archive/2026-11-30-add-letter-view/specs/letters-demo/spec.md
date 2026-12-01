# Spec Delta

## MODIFIED Requirements

### Requirement: The demo opens on the draft
On arrival, the demo SHALL show the letter view, with the accepted letter
beside the draft and the draft active. In the workbench, they SHALL be in
slots A and B. The draft SHALL be editable, and the accepted letter
read-only, as with any folder.

#### Scenario: Arriving
- **GIVEN** the visit starts at 10:00 UTC on December 1, 2026
- **WHEN** the visitor opens `/demo/letters`
- **THEN** the letter view shows the accepted letter captioned "Accepted · Nov 30 · Dana" beside the draft captioned "Draft · Dec 1", and the draft is active

### Requirement: Start over
**Start over**, in the demo's note and in the folder section, SHALL restore
the demo as it was on arrival, dated from the same visit time. Seals, edits,
new files and letters, and library pages made in the demo SHALL be discarded.

#### Scenario: Starting over after a seal
- **GIVEN** the visitor accepted the draft and created a new letter in the demo
- **WHEN** they choose Start over
- **THEN** the Letters list again shows the 4 sample letters, the newest a Draft, and the letter view shows the accepted letter beside the draft

### Requirement: Leaving the demo
**Leave the demo**, in the demo's note, SHALL open the visitor's own workbench
at `/`, as they left it. Every link from the demo to another page, including
the A4 mark and the Help menu's links, SHALL load that page in full, and no
page SHALL be fetched before its link is chosen.

#### Scenario: Leaving
- **WHEN** the visitor chooses Leave the demo
- **THEN** the browser opens `/` and shows the visitor's own pages

#### Scenario: The A4 mark in the demo's workbench
- **GIVEN** the visitor chose Workbench in the demo
- **WHEN** 10 seconds pass with the A4 mark in view
- **THEN** no request for `/` has been made, and choosing the A4 mark loads `/` in full

## ADDED Requirements

### Requirement: The demo's note
The demo SHALL show one line saying it's the Letters demo and nothing is
saved, with **Start over** and **Leave the demo**, above the sheets in both
the letter view and the workbench. It SHALL NOT list steps. The Pages panel
SHALL NOT warn that storage is blocked.

#### Scenario: Arriving
- **WHEN** the visitor opens `/demo/letters`
- **THEN** one line reads "Letters demo · nothing is saved" with Start over and Leave the demo, and no steps are listed

## REMOVED Requirements

### Requirement: The guide banner
**Reason**: The four-step banner made the demo busier than the review it
shows. The demo's note says it's a demo and nothing is saved, and the letter
view's line offers each step's action where it applies.
**Migration**: None. Seal…, Postmark…, and Next session… stay on the letter
view's line, and Start over and Leave the demo move to the note.
