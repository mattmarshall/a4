# Spec Delta

## MODIFIED Requirements

### Requirement: Row cards
Resting the pointer on a row's mark for 200 ms, or pressing Ctrl+. (period)
with the caret on a row, SHALL bring that row's line into focus and open its
card as the line's caption: the row number and columns used, the stack's
reading, the other stacks' readings, then its findings. Esc, or the focus
leaving, SHALL close it.

#### Scenario: Asking a mark
- **GIVEN** Repetition is chosen, and row 9 holds "rollout", used 6 times on the page
- **WHEN** the person rests the pointer on row 9's mark for 200 ms
- **THEN** a card opens whose first reading names "rollout" and its 6 uses, followed by row 9's kind, cost, and change

#### Scenario: From the keyboard
- **GIVEN** the caret is on row 14
- **WHEN** the person presses Ctrl+.
- **THEN** row 14's card opens, and Esc closes it

### Requirement: The line previews its stack
While a row is in focus, that row and its strip SHALL show the stack's lens,
and the other rows SHALL keep theirs.

#### Scenario: Previewing Cost
- **GIVEN** Cost is chosen and nothing is shown on the page
- **WHEN** row 11 comes into focus
- **THEN** row 11 and its strip show its token boundaries and no other row does

### Requirement: Markers
A **Markers** select beside the stack SHALL offer Shown, Muted, and Hidden,
Shown by default and remembered in the browser. Muted SHALL draw every mark
and lozenge in gray at 45% opacity. Hidden SHALL draw no row marks, and
hovering the margin SHALL bring up no focus or row card; Ctrl+. SHALL still
bring the caret's line into focus with its card. The page mark SHALL stay.

#### Scenario: Muting
- **WHEN** the person chooses Muted
- **THEN** every row mark and lozenge is gray and faint, and resting on a mark still brings its line into focus with its card

#### Scenario: Hiding
- **WHEN** the person chooses Hidden
- **THEN** no row marks are drawn, hovering the margin opens no card, and the page mark stays

#### Scenario: Keys with hidden markers
- **GIVEN** Hidden is chosen, and the caret is on row 6
- **WHEN** the person presses Ctrl+.
- **THEN** row 6's line comes into focus with its card
