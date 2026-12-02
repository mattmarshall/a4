# Spec Delta

## ADDED Requirements

### Requirement: Row readouts
Bringing a row's line into focus (line-focus spec) SHALL show its readout in
the lens's rail. The first line SHALL give the row number, the columns used,
and the stack's reading. The second SHALL give the row's findings, or, when
it has none, the other stacks' readings. Text that doesn't fit SHALL end in
an ellipsis. Esc, or the focus leaving, SHALL close the readout.

#### Scenario: Asking a mark
- **GIVEN** Repetition is chosen, and row 9 holds "rollout", used 6 times on the page
- **WHEN** the pointer slows on row 9's mark and its line comes into focus
- **THEN** the rail's first line names "rollout" and its 6 uses, and its second gives row 9's kind, cost, and change

#### Scenario: From the keyboard
- **GIVEN** the caret is on row 14
- **WHEN** the person presses Ctrl+.
- **THEN** row 14's readout shows in the lens, and Esc closes it

#### Scenario: A finding
- **GIVEN** row 12 uses 77 of 80 columns
- **WHEN** row 12 comes into focus
- **THEN** the rail's second line gives a lozenge and "Nearly full: 77 of 80 columns"

### Requirement: Readout actions
The readout SHALL offer **Go to row N** when its line restates or duplicates
row N, which brings row N into focus and outlines the first row as its
match; **Mark "term"** for its line's most repeated term, which highlights
that term everywhere on the page until it's unmarked; and **Show on the
page** or **Hide from the page**.

#### Scenario: Following a restatement
- **GIVEN** row 22's line restates row 7's
- **WHEN** the person chooses Go to row 7 on row 22's readout
- **THEN** row 7's line comes into focus and row 22 is outlined as its match

#### Scenario: Marking a word
- **WHEN** the person chooses Mark "rollout" on a readout
- **THEN** all 6 occurrences of "rollout" are highlighted on the page and in the lens, and the readout offers Unmark "rollout"

## MODIFIED Requirements

### Requirement: The line previews its stack
While a row is in focus, that row on the page and its line in the lens SHALL
show the stack's lens, and the other rows SHALL keep theirs.

#### Scenario: Previewing Cost
- **GIVEN** Cost is chosen and nothing is shown on the page
- **WHEN** row 11 comes into focus
- **THEN** row 11 and its line in the lens show its token boundaries and no other row does

### Requirement: Markers
A **Markers** select beside the stack SHALL offer Shown, Muted, and Hidden,
Shown by default and remembered in the browser. Muted SHALL draw every mark
and lozenge in gray at 45% opacity. Hidden SHALL draw no row marks, and the
pointer on the margin SHALL bring up no focus; Ctrl+. SHALL still bring the
caret's line into focus with its readout. The page mark SHALL stay.

#### Scenario: Muting
- **WHEN** the person chooses Muted
- **THEN** every row mark and lozenge is gray and faint, and slowing on a mark still brings its line into focus with its readout

#### Scenario: Hiding
- **WHEN** the person chooses Hidden
- **THEN** no row marks are drawn, the pointer on the margin brings up no focus, and the page mark stays

#### Scenario: Keys with hidden markers
- **GIVEN** Hidden is chosen, and the caret is on row 6
- **WHEN** the person presses Ctrl+.
- **THEN** row 6's line comes into focus with its readout

## REMOVED Requirements

### Requirement: Row cards
**Reason**: Replaced by Row readouts. A card opened over the page covered the text the person was reading.
**Migration**: None.

### Requirement: Card actions
**Reason**: Replaced by Readout actions, which are the same actions in the lens's rail.
**Migration**: None.
