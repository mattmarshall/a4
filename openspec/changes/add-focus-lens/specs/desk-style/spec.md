# Spec Delta

## ADDED Requirements

### Requirement: Ornament on desk objects and cards
Desk objects and the cards about the page SHALL use the desk style's
ornament: a stepped bezel or stepped corners, a double brass hairline rule
for edges and dividers, a lozenge for a finding, and a chevron for
direction. Text in a card SHALL sit on the app theme's surface color.

#### Scenario: The page card
- **WHEN** the page card opens in the dark theme
- **THEN** it has stepped corners and a double brass edge, and its text is on the dark theme's surface

## REMOVED Requirements

### Requirement: Ornament
**Reason**: Its scenario opened a row card, which the lens's readout replaces (line-focus spec). The same rule is restated as Ornament on desk objects and cards, with the page card as its scenario.
**Migration**: None.
