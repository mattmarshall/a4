# Spec Delta

## MODIFIED Requirements

### Requirement: One-row top bar
The workbench SHALL keep a single row of controls above the desk: the A4 mark,
the Pages toggle, the open page's name and save status, Single or Compare,
zoom, and an Inspector toggle. The margin stack's controls SHALL sit on the
desk, not in the top bar. It SHALL put all other workbench controls in menus.
At 1440 × 900, the row SHALL be at most 56 px tall.

#### Scenario: The top bar at a laptop size
- **GIVEN** a 1440 × 900 window in Single view
- **WHEN** the workbench opens
- **THEN** the controls fit on one row at most 56 px tall, and the page's name and save status are on it

#### Scenario: The top bar on a narrower window
- **GIVEN** a 1100 × 800 window in Single view
- **WHEN** the workbench opens
- **THEN** the controls still fit on one row, and the save status shows as a colored dot whose text stays in its accessible name

#### Scenario: No lens tabs
- **WHEN** the workbench opens
- **THEN** the top bar holds no lens buttons, and "Margin shows" is on the desk

### Requirement: Lens legend on the desk
While a stack is shown on the page, or a model lens is active, its legend
SHALL appear on the desk beside the page. With Ink, no legend SHALL be shown.

#### Scenario: Choosing a lens
- **WHEN** the user shows Shape on the page
- **THEN** a legend naming the line classes and their colors appears on the desk

#### Scenario: Back to Ink
- **WHEN** the user hides it from the page
- **THEN** the legend disappears
