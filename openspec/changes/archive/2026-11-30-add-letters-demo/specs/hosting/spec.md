# Spec Delta

## MODIFIED Requirements

### Requirement: Routes
The application SHALL serve the workbench at /, the explainer at /why, the
`<a4-sheet>` element's page at /element, and the Letters demo at
/demo/letters, and SHALL respond with a not-found page for other paths.

#### Scenario: Unknown path
- **WHEN** a user opens /does-not-exist
- **THEN** the response status is 404

#### Scenario: The Letters demo
- **WHEN** a user opens /demo/letters
- **THEN** the response status is 200 and the workbench opens on the Letters demo
