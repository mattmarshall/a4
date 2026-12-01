# Spec Delta

## MODIFIED Requirements

### Requirement: Comparing with the previous letter
Opening a letter that has an earlier letter SHALL show it in the letter view
beside the previous letter (the one just before it by name), with the previous
letter in slot A and the opened letter in slot B, which becomes active.
Opening the first letter SHALL open it on its own.

#### Scenario: Opening the newest letter
- **GIVEN** letters "2026-11-24-1700-auth.md" and "2026-11-25-0930-auth.md"
- **WHEN** the user opens "2026-11-25-0930-auth.md"
- **THEN** the letter view shows "2026-11-24-1700-auth.md" beside "2026-11-25-0930-auth.md", and choosing Workbench shows them in A and B
