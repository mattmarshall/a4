# letter-view Specification

## Purpose

A quiet view for reading and sealing a letter: the letter, the one before it,
and a few tools, with nothing else from the workbench in view.

## Requirements

### Requirement: Opening a letter shows the letter view
Opening a letter from the Letters group or the Letters list SHALL show the
letter view: the opened letter on the right, active, and the letter before it
by name on the left. The first letter SHALL show on its own. Editing SHALL
work as in the workbench: a draft is editable, and a sealed letter is
read-only.

#### Scenario: Opening the newest letter
- **GIVEN** an accepted letter "2026-11-24-1700-auth.md" and a draft "2026-11-25-0930-auth.md"
- **WHEN** the person opens "2026-11-25-0930-auth.md" from the Letters group
- **THEN** the letter view shows "2026-11-24-1700-auth.md" on the left and "2026-11-25-0930-auth.md" on the right, and typing changes the draft

#### Scenario: The first letter
- **GIVEN** a folder whose only letter is "2026-11-24-1700-auth.md"
- **WHEN** the person opens it
- **THEN** the letter view shows that letter alone

### Requirement: What the letter view leaves out
The letter view SHALL NOT show the top bar, any menu, the lens choice or a
lens legend, zoom, the Pages panel, the Inspector, slot pickers, save status,
token counts, verdicts, or the pose and camera panel.

#### Scenario: A letter opens
- **WHEN** a letter opens in the letter view
- **THEN** none of the top bar, menus, lenses, zoom, Pages panel, Inspector, slot pickers, save status, token counts, verdicts, or pose and camera panel is shown

### Requirement: Captions in words
Each sheet SHALL have a caption with its letter's state and the UTC date from
its name, and for an accepted or returned letter, its signer. When both
letters have the same date, each caption SHALL add the UTC time. A caption
SHALL NOT say A or B, and SHALL give the letter's path as its tooltip.

#### Scenario: An accepted letter beside a draft
- **GIVEN** "2026-11-29-1747-rate-limits.md" accepted by "Dana", and the draft "2026-11-30-1747-rate-limits.md"
- **WHEN** the draft opens in the letter view
- **THEN** the captions read "Accepted · Nov 29 · Dana" and "Draft · Nov 30"

#### Scenario: Two letters on one day
- **GIVEN** "2026-11-30-0900-auth.md" returned by "Matt", and the draft "2026-11-30-1430-auth.md"
- **WHEN** the draft opens in the letter view
- **THEN** the captions read "Returned · Nov 30 09:00 UTC · Matt" and "Draft · Nov 30 14:30 UTC"

#### Scenario: A broken seal
- **GIVEN** "2026-11-28-1747-rate-limits.md", whose seal is broken, before the opened letter
- **WHEN** the letter view opens
- **THEN** its caption reads "Broken seal · Nov 28"

### Requirement: The line under a draft
Under an opened draft, one line SHALL show its fit as rows used of its page's
rows, then **Show changes** when a letter is before it, then **Seal…**, which
works as in the workbench.

#### Scenario: A draft that fits
- **GIVEN** an A4 draft that uses 28 rows
- **WHEN** it opens in the letter view
- **THEN** the line reads "Fits · 28 of 60 rows" and offers Show changes and Seal…

#### Scenario: A draft over the page
- **GIVEN** an A4 draft that uses 63 rows
- **WHEN** it opens in the letter view
- **THEN** the line reads "3 rows over · 63 of 60 rows"

### Requirement: The line under a sealed letter
Under an opened letter with a postmark, one line SHALL show its state, with
its signer for an accepted or returned letter, then **Show changes** when a
letter is before it, then **Postmark…** and **Next session…**, which work as
in the workbench.

#### Scenario: After accepting the draft
- **GIVEN** a draft open in the letter view
- **WHEN** the person accepts it as "Dana"
- **THEN** the line reads "Accepted by Dana" and offers Show changes, Postmark…, and Next session…, and Seal… is gone

### Requirement: Show changes
**Show changes** SHALL mark every row of the opened letter whose line is not
in the letter before it, matching whole lines in order, and leave the other
rows unmarked. It SHALL be off when a letter opens, become **Hide changes**
while on, follow edits to the draft, and run on the device with no network
request.

#### Scenario: A changed line and an added one
- **GIVEN** the letter before reads "a", "b", "c", one line each, and the opened letter reads "a", "B", "c", "d"
- **WHEN** the person chooses Show changes
- **THEN** rows 2 and 4 are marked, and rows 1 and 3 are not

#### Scenario: A changed line that wraps
- **GIVEN** a changed line of 100 characters in an A4 letter, whose rows are 80 columns wide
- **WHEN** the person chooses Show changes
- **THEN** both rows the line takes are marked

#### Scenario: Off on arrival
- **WHEN** a letter opens in the letter view
- **THEN** no row is marked, and the control reads Show changes

### Requirement: The Letters list
A **Letters** control SHALL open a list of the folder's letters, newest first,
each with the date from its name and its state. The list SHALL be closed when
the letter view opens, and SHALL close on Esc or when a letter is chosen,
which opens that letter in the letter view.

#### Scenario: Choosing an older letter
- **GIVEN** the letter view showing the newest of 4 letters
- **WHEN** the person opens Letters and chooses the oldest
- **THEN** the list closes and the letter view shows the oldest letter alone

### Requirement: Back to the workbench
A **Workbench** control SHALL show the full workbench in Compare, with the
letter on the left in slot A and the opened letter in slot B, active.
Opening a letter from the Letters group SHALL return to the letter view.

#### Scenario: Leaving the letter view
- **GIVEN** the letter view showing "2026-11-24-1700-auth.md" beside "2026-11-25-0930-auth.md"
- **WHEN** the person chooses Workbench
- **THEN** the workbench shows Compare with "2026-11-24-1700-auth.md" in A and "2026-11-25-0930-auth.md" in B, B active, with its top bar and panels

### Requirement: The view survives a reload
A reload SHALL keep the view that was showing: the letter view, if the page in
the active slot is still a letter, or the workbench.

#### Scenario: Reloading in the letter view
- **GIVEN** the letter view showing a draft
- **WHEN** the person reloads the page
- **THEN** the letter view shows the same two letters

### Requirement: Sheets facing the reader
In the 3D rendering, the letter view SHALL show the sheets flat and facing
the reader, with tilt and turn at 0°, and SHALL still play the fold when a
letter is accepted. Back in the workbench, the camera SHALL be as the person
left it there.

#### Scenario: Accepting in 3D
- **GIVEN** the 3D rendering, with the workbench's tilt at 32°
- **WHEN** a draft opens in the letter view and the person accepts it
- **THEN** the sheets show at tilt 0° and turn 0°, the fold plays, and choosing Workbench shows the sheets at tilt 32° again

### Requirement: The control budget
Besides the sheets and their captions, the letter view SHALL show at most 7
controls at once, counting every button and link, including any notice above
the sheets.

#### Scenario: A draft in the Letters demo
- **WHEN** the Letters demo opens on its draft
- **THEN** the letter view shows 6 controls: Letters, Workbench, Show changes, Seal…, Start over, and Leave the demo

#### Scenario: A sealed letter in the Letters demo
- **GIVEN** the visitor accepted the draft in the Letters demo
- **WHEN** the letter view updates
- **THEN** it shows 7 controls: Letters, Workbench, Show changes, Postmark…, Next session…, Start over, and Leave the demo

### Requirement: Marks in the letter view
The letter view SHALL show the row marks and the page mark, with row cards,
but not the reel or the margin selects. Its marks SHALL be in Changes when a
letter is before the opened one, and in Shape otherwise. They SHALL be muted
when Markers is Shown, and hidden when it is Hidden.

#### Scenario: A draft beside the letter before
- **GIVEN** Markers is Shown
- **WHEN** a draft opens in the letter view beside the letter before it
- **THEN** its marks are muted and in Changes, a mark's card opens on hover, and no reel is shown
