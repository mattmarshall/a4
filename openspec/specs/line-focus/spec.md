# line-focus Specification

## Purpose

Brings lines of a sheet into focus: lifted off the page, square to the
screen, large enough to read, and joined to the slot they came from, so a
person can review a page line by line with the pointer or the keys.

## Requirements

### Requirement: Bringing a line into focus
Resting the pointer on a row's mark, or pressing Ctrl+. (period) with the
caret on a row, SHALL bring that row's line into focus. A blank row SHALL
have no focus. At most one line SHALL be the primary focus on the desk at a
time.

#### Scenario: Hovering a mark
- **GIVEN** a 3D sheet whose row 9 holds text
- **WHEN** the pointer rests on row 9's mark for 200 ms
- **THEN** row 9's line lifts off the page into focus

#### Scenario: From the keyboard
- **GIVEN** the caret is on row 14
- **WHEN** the person presses Ctrl+.
- **THEN** row 14's line comes into focus at once

#### Scenario: A blank row
- **GIVEN** row 3 is blank
- **WHEN** the pointer rests on row 3's mark
- **THEN** nothing comes into focus

### Requirement: The hover pause
A line SHALL come into focus only after the pointer has rested on its mark
for 200 ms. While a line is in focus from hovering, another row's mark SHALL
take over after the pointer rests on it for 100 ms. A focus from hovering
SHALL drop 150 ms after the pointer leaves both the marks and the caption,
and SHALL stay if the pointer returns within that time.

#### Scenario: Passing over the marks
- **WHEN** the pointer moves down the margin across 10 marks, resting less than 200 ms on each, and leaves
- **THEN** no line comes into focus, and no row card opens

#### Scenario: Moving between marks
- **GIVEN** row 9 is in focus from hovering
- **WHEN** the pointer moves to row 10's mark and rests there 100 ms
- **THEN** row 10's line takes the focus from row 9's

#### Scenario: Crossing to the caption
- **GIVEN** row 9 is in focus from hovering
- **WHEN** the pointer leaves the mark and reaches the caption 120 ms later
- **THEN** row 9 stays in focus

### Requirement: The strip in 3D
In 3D, the focused line SHALL be shown as a strip of the page that rises
from its slot toward the viewer, square to the screen whatever the sheet's
tilt, turn, or curl. Its cells SHALL be at least 1.5 times as tall on screen
as the slot's, and at least 16 CSS px tall, unless the strip would then not
fit the canvas less 16 px each side, when it fits that width.

#### Scenario: A tilted, turned sheet
- **GIVEN** a 3D sheet at a tilt of 32° and a turn of 20°
- **WHEN** row 9 comes into focus
- **THEN** the strip's top and bottom edges are level on screen, and its cells are at least 16 CSS px tall

#### Scenario: Repainted sharp
- **WHEN** a row comes into focus
- **THEN** the strip's glyphs are painted at the strip's size on screen, not enlarged from the page's texture

### Requirement: Placing the strip
The strip SHALL show the line's used columns, at least 8, and SHALL sit
clear of its slot: above it on screen, or below it when it doesn't fit above
within the canvas. No part of the strip SHALL cover the slot's row.

#### Scenario: A row near the top
- **GIVEN** a 3D sheet that fills the canvas
- **WHEN** row 0 comes into focus
- **THEN** its strip sits below row 0's slot, inside the canvas

#### Scenario: A short line
- **WHEN** a row holding "Gotchas." comes into focus
- **THEN** its strip is 8 columns wide

### Requirement: Joined to its slot
While a strip is up in 3D, its slot on the page SHALL be drawn as a shallow
hollow. The strip SHALL be lit by the desk lamp, SHALL cast a shadow onto
its slot that moves with the lamp, and SHALL be joined to the slot by four
pale brass side faces running from the slot's edges to the strip's.

#### Scenario: Moving the lamp
- **GIVEN** row 9 is in focus on a 3D sheet
- **WHEN** the person sets the light to 90° in the pose panel
- **THEN** the strip's shadow on the slot moves away from the new light, and the strip's highlight moves with it

#### Scenario: Following it back
- **WHEN** row 9 comes into focus
- **THEN** four translucent brass faces run from the corners of row 9's slot to the corners of the strip

### Requirement: The strip in flat rendering
In flat rendering, the focused line SHALL rise over the page as a strip
with the same size and placement rules, a drop shadow, its slot drawn as a
shallow hollow, and pale brass side faces drawn flat from the slot's edges
to the strip's.

#### Scenario: No WebGPU
- **GIVEN** a browser without WebGPU, so the sheet renders flat
- **WHEN** the pointer rests on row 9's mark for 200 ms
- **THEN** row 9's line rises over the page as a strip joined to its slot

### Requirement: Related lines
When the primary line duplicates another line, or restates one, that line
SHALL rise too as a related focus, lower and smaller, its cells 75% as tall
as the primary's. A duplicate SHALL be chosen over a restatement. In
Compare, the matching line on the other sheet SHALL rise as a related focus
on that sheet.

#### Scenario: A duplicate line
- **GIVEN** rows 12 and 20 hold the same line
- **WHEN** row 20 comes into focus
- **THEN** row 12 rises as a related focus beside it, smaller and lower

#### Scenario: Compare
- **GIVEN** Compare, with sheet A's row 7 matching sheet B's row 8
- **WHEN** row 8 on sheet B comes into focus
- **THEN** row 7 on sheet A rises as a related focus

#### Scenario: A changed line in Compare
- **GIVEN** Compare, with sheet B's row 5 matching no line on sheet A
- **WHEN** row 5 on sheet B comes into focus
- **THEN** nothing rises on sheet A

### Requirement: Block focus
While a line is in focus, M-h (Alt+H) SHALL widen the focus to the caret's
block: the run of lines with text around the caret, between blank lines. The
block SHALL rise as one strip under the same rules, scaled down if needed to
fit the canvas.

#### Scenario: Widening to a paragraph
- **GIVEN** rows 4 to 7 hold text with blank rows 3 and 8, and row 5 is in focus by keys
- **WHEN** the person presses Alt+H
- **THEN** rows 4 to 7 rise together as one strip

### Requirement: Moving the focus
While a line is in focus, M-n and M-p (Alt+N and Alt+P) SHALL move the caret
to the next or previous row with text, and M-g n and M-g p (Alt+G, then N or
P) to the next or previous row with a finding. The focus SHALL move with the
caret. At the first or last such row the caret SHALL stay.

#### Scenario: Stepping down
- **GIVEN** row 4 is in focus, row 5 is blank, and row 6 holds text
- **WHEN** the person presses Alt+N
- **THEN** the caret moves to row 6 and row 6's line comes into focus

#### Scenario: Jumping to findings
- **GIVEN** row 4 is in focus, and only rows 12 and 20 have findings
- **WHEN** the person presses Alt+G, then N, twice
- **THEN** the focus moves to row 12, then to row 20

#### Scenario: The last finding
- **GIVEN** row 20 is in focus and no later row has a finding
- **WHEN** the person presses Alt+G, then N
- **THEN** the focus stays on row 20

### Requirement: Leaving the focus
Esc, Ctrl+G, or Ctrl+. on the focused line SHALL leave the focus. The Alt
keys SHALL act only while a line is in focus; otherwise they SHALL type as
they would without A4.

#### Scenario: Leaving
- **GIVEN** row 9 is in focus by keys
- **WHEN** the person presses Ctrl+G
- **THEN** the strip sinks back into its slot and nothing is in focus

#### Scenario: Typing ñ
- **GIVEN** nothing is in focus, and the caret is in a sheet on a Mac
- **WHEN** the person types Option+N, then N
- **THEN** "ñ" is typed into the sheet

### Requirement: Focus follows the caret
While a line is in focus by keys, moving the caret to another row by any
means SHALL move the focus to that row. Resting the pointer on a mark SHALL
show that row instead, and when the pointer leaves, the focus SHALL return
to the caret's row.

#### Scenario: Arrow keys
- **GIVEN** row 9 is in focus by keys
- **WHEN** the person presses the down arrow
- **THEN** the caret moves to row 10 and row 10's line comes into focus

#### Scenario: Hovering while focused by keys
- **GIVEN** row 9 is in focus by keys
- **WHEN** the pointer rests on row 15's mark, then leaves the marks
- **THEN** row 15 comes into focus, and 150 ms after the pointer leaves, row 9 is in focus again

### Requirement: The caption
The focused line's row card SHALL be its caption, aligned to the strip's
left edge on the side away from its slot: above the strip when the strip
sits above its slot, below it when the strip sits below. It SHALL hold the
card's readings, findings, and actions, and SHALL NOT cover the slot. Go to
row N SHALL bring row N into focus.

#### Scenario: Reading the caption
- **GIVEN** Repetition is chosen, and row 9 holds "rollout", used 6 times on the page
- **WHEN** row 9 comes into focus, its strip above its slot
- **THEN** a caption above the strip names "rollout" and its 6 uses, and row 9's slot stays in view

#### Scenario: Going to a restated row
- **GIVEN** row 22 restates row 7, and row 22 is in focus
- **WHEN** the person chooses Go to row 7 on the caption
- **THEN** row 7's line comes into focus

### Requirement: Pressing the strip
A press on the strip SHALL put the caret in the focused line at the column
under the pointer, and SHALL NOT reach the page beneath. Row marks under the
strip SHALL still respond to the pointer.

#### Scenario: Placing the caret
- **GIVEN** row 9 is in focus, and its strip covers rows 4 to 6 on screen
- **WHEN** the person clicks the strip over its tenth cell
- **THEN** the caret moves to row 9, column 10, and not into rows 4 to 6

### Requirement: Focus motion
A strip SHALL rise from its slot and settle within 250 ms with at most one
overshoot, and SHALL sink back within 250 ms when the focus leaves. Under
reduced motion it SHALL appear and disappear with no motion. The sheet SHALL
draw no frames while no strip is moving.

#### Scenario: Reduced motion
- **GIVEN** the system asks for reduced motion
- **WHEN** row 9 comes into focus
- **THEN** its strip appears in place at once, with no rise or overshoot

#### Scenario: At rest
- **GIVEN** row 9's strip has settled
- **WHEN** nothing changes for 1 second
- **THEN** the sheet draws no frames

### Requirement: Focus follows the text
After an edit, a focused line's strip SHALL show the new text by the next
paint. If the focused row becomes blank or no longer exists, the focus SHALL
leave.

#### Scenario: Typing in a focused line
- **GIVEN** row 9 is in focus by keys
- **WHEN** the person types "now " at the caret
- **THEN** the strip shows "now " in row 9's line by the next paint

#### Scenario: Deleting the line
- **GIVEN** row 9 is the last row with text and is in focus
- **WHEN** the person deletes row 9's text
- **THEN** the focus leaves

### Requirement: Focus stays on the device
Bringing lines into focus and painting their strips SHALL make no network
request.

#### Scenario: No request
- **WHEN** the person steps through 20 lines with Alt+N and hovers 10 marks
- **THEN** no network request is made
