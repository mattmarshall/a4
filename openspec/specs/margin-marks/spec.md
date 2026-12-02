# margin-marks Specification

## Purpose

Makes the page's right margin a readout of its lines: one mark per row whose
length shows how full the row is and whose color shows the chosen margin
stack, with a card that tells the rest when asked.

## Requirements

### Requirement: Row marks
For every used row, the right margin SHALL show a mark whose length is the
row's non-whitespace characters divided by the column count, aligned with
the row, in the color the margin stack gives that row. A row past the page's
last row SHALL take the overflow color in every stack.

#### Scenario: Full and blank rows
- **WHEN** row 1 holds 80 non-whitespace characters and row 2 is blank
- **THEN** row 1's mark is full length and row 2 has no mark

#### Scenario: Past the page
- **GIVEN** an A4 page whose text uses 63 rows
- **WHEN** any stack is chosen
- **THEN** the marks of rows 61 to 63 take the overflow color

### Requirement: The margin stacks
The margin stack SHALL be Shape, Cost, Repetition, or Changes, Shape by
default, remembered in the browser. It SHALL change only the marks' colors
and the order of a card's readings, never the page text.

#### Scenario: Choosing a stack
- **WHEN** the person chooses Cost
- **THEN** the marks take Cost's colors, their lengths don't change, and the page text is unchanged

### Requirement: Shape
In Shape, a row's mark SHALL take its line's kind: prose, structured, or
heading, each in its own color.

#### Scenario: A sentence and a field
- **WHEN** Shape is chosen on a page with the sentence "The limiter is written and tested on its own." and the line "owner: Priya"
- **THEN** the two rows' marks are in different colors

### Requirement: Cost
In Cost, a row's mark SHALL be strong when its line averages under 3.3
characters per estimated token, moderate from 3.3 up to 3.8, and plain at
3.8 or more.

#### Scenario: Scaffolding costs more
- **WHEN** Cost is chosen on a page with the line `{"a": [1, 2], "b": {"c": 3}}` and the sentence "The rollout holds at half of the keys for now."
- **THEN** the JSON line's mark is strong and the sentence's mark is plain

### Requirement: Repetition
In Repetition, a row's mark SHALL be strong when its line restates another
(semantic similarity of 0.85 or more, once the semantic model has scored the
page) or holds a term used 6 or more times on the page; moderate when it
holds a term used 3 to 5 times; and plain otherwise. Before the model has
scored, only terms SHALL count.

#### Scenario: An overused term
- **GIVEN** "rollout" appears 6 times on the page, once in row 9
- **WHEN** Repetition is chosen
- **THEN** row 9's mark is strong

### Requirement: Changes
In Changes, a row's mark SHALL be strong when its line isn't in the
reference text, matching whole lines in order. The reference SHALL be the
letter before an opened letter, or the other sheet in Compare. With no
reference, every mark SHALL be plain, and cards SHALL say there's nothing to
compare against.

#### Scenario: A letter beside the one before
- **GIVEN** a letter whose row 5 differs from the letter before it, and whose row 3 is the same
- **WHEN** Changes is chosen
- **THEN** row 5's mark is strong and row 3's is plain

#### Scenario: Nothing to compare
- **GIVEN** a library page open on its own
- **WHEN** Changes is chosen
- **THEN** every mark is plain, and a row's card says there's nothing to compare against

### Requirement: Findings on a row
A row SHALL show a lozenge after its mark when it has a finding. Warnings: it
restates another line, duplicates another line, or lies past the page.
Notes: it holds a term used 4 or more times on the page, or it fills 95% or
more of the columns. A warning's lozenge SHALL be brass, a note's gray.

#### Scenario: A duplicate line
- **GIVEN** rows 4 and 12 hold the same line
- **WHEN** the marks are drawn
- **THEN** rows 4 and 12 each show a brass lozenge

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

### Requirement: Card actions
A card SHALL offer **Go to row N** when its line restates or duplicates row
N, which opens row N's card; **Mark "term"** for its line's most repeated
term, which highlights that term everywhere on the page until it's unmarked;
and **Show on the page** or **Hide from the page**.

#### Scenario: Following a restatement
- **GIVEN** row 22's line restates row 7's
- **WHEN** the person chooses Go to row 7 on row 22's card
- **THEN** row 7's card opens and row 22 is outlined as its match

#### Scenario: Marking a word
- **WHEN** the person chooses Mark "rollout" on a card
- **THEN** all 6 occurrences of "rollout" are highlighted on the page, and the card offers Unmark "rollout"

### Requirement: The line previews its stack
While a row is in focus, that row and its strip SHALL show the stack's lens,
and the other rows SHALL keep theirs.

#### Scenario: Previewing Cost
- **GIVEN** Cost is chosen and nothing is shown on the page
- **WHEN** row 11 comes into focus
- **THEN** row 11 and its strip show its token boundaries and no other row does

### Requirement: Showing a stack on the page
Show on the page SHALL apply the stack's lens to the whole page: Structure
for Shape, Tokens for Cost, Repetition for Repetition, and a wash on the
changed lines for Changes. It SHALL be remembered in the browser, and SHALL
stay on, for the new stack, when the stack changes.

#### Scenario: Turning to another stack
- **GIVEN** Shape is shown on the page
- **WHEN** the person chooses Repetition
- **THEN** the page shows the Repetition lens

### Requirement: The page mark
The top-right margin SHALL hold a page mark: a bar as long as the rows used
over the page's rows, and a lozenge when any row has a finding. Hovering it
SHALL open the page card: rows used of the page's rows, estimated tokens, the
verdict, lines changed against the reference, and rows with findings.

#### Scenario: The page card
- **GIVEN** a draft letter of 28 rows, 15 of them changed since the letter before, with findings on 4 rows
- **WHEN** the person hovers the page mark
- **THEN** the card reads 28 of 60 rows, its tokens and verdict, 15 lines changed, and 4 rows with findings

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

### Requirement: Marks stay on the device
Computing marks and cards SHALL make no network request. Close-in-meaning
readings SHALL come only from findings the semantic model has already
computed on the device for the current text.

#### Scenario: No request
- **WHEN** the person turns through every stack and opens cards on 10 rows
- **THEN** no network request is made

### Requirement: Marks follow the text
After an edit, marks and an open card SHALL describe the new text by the
next paint. Readings from a model SHALL be dropped until the model has
scored the new text.

#### Scenario: Editing a restated line
- **GIVEN** row 22 shows a lozenge for restating row 7
- **WHEN** the person rewrites row 22
- **THEN** its restating lozenge is gone until the model scores the new text
