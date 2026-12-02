# Spec Delta

## ADDED Requirements

### Requirement: The lens
A line in focus SHALL be shown in a lens: a band square to the screen,
centered vertically in the part of the desk the window shows, and as wide as
the desk less 16 px on each side. The lens SHALL show the focused line at its
center between the line above and the line below, with every column of the
page at one cell size. The lens SHALL stay in place while the focus moves,
and the text SHALL scroll through it.

#### Scenario: A tilted, turned sheet
- **GIVEN** a 3D sheet at a tilt of 32° and a turn of 20°
- **WHEN** row 9 comes into focus
- **THEN** the lens's top and bottom edges are level on screen, row 9's line sits at its center, and rows 8 and 10 sit above and below it

#### Scenario: A short line
- **WHEN** a row holding "Gotchas." comes into focus
- **THEN** its cells are the same size as an 80-column line's, and the lens is as wide as it is for any other line

#### Scenario: Stepping keeps the lens still
- **GIVEN** row 9 is in focus
- **WHEN** the person presses Alt+N, and row 10 holds text
- **THEN** the lens stays where it is on screen, and row 10's line scrolls into its center

#### Scenario: Repainted sharp
- **WHEN** a row comes into focus
- **THEN** the lens's glyphs are painted at the lens's size, not enlarged from the page's texture

### Requirement: The neighbors
Each line in the lens other than the one at its center SHALL be blurred
2.6 px and faded by 32% of its opacity for each row it is from the center,
measured continuously as the text scrolls.

#### Scenario: At rest
- **GIVEN** row 9 is in focus and the text has settled
- **THEN** row 9's line is sharp at full opacity, and rows 8 and 10 are each blurred 2.6 px at 68% opacity

#### Scenario: Halfway
- **WHEN** the text has scrolled half a row from row 9 toward row 10
- **THEN** rows 9 and 10 are each blurred 1.3 px at 84% opacity

### Requirement: One focus in the scene
At most one line in the scene SHALL be in focus, whichever sheet it is on.
In Compare, bringing a line on one sheet into focus SHALL take the focus
from the other sheet, and the lens's text SHALL cross-fade to the new
sheet's lines within 200 ms instead of scrolling.

#### Scenario: Compare
- **GIVEN** Compare, with row 7 on sheet A in focus
- **WHEN** the pointer slows on row 8's mark on sheet B
- **THEN** row 8 of sheet B is in the lens, nothing on sheet A is in focus, and sheet A is shaded whole

#### Scenario: A duplicate line
- **GIVEN** rows 12 and 20 hold the same line
- **WHEN** row 20 comes into focus
- **THEN** only row 20's line is in the lens, and row 12 stays shaded on the page

### Requirement: The shade
While a line is in focus, the scene SHALL be shaded: the focused page's
other rows, and every other sheet, at 47% black, and the desk at 33% black.
The focused line's slot on its page SHALL stay unshaded and SHALL follow the
text as it scrolls. In 3D the slot SHALL lie on the paper, following its
tilt, turn, and curl. Flat rendering SHALL draw the same shade.

#### Scenario: A tilted sheet
- **GIVEN** a 3D sheet at a tilt of 32°
- **WHEN** row 9 comes into focus
- **THEN** row 9's slot on the page stays as bright as before, the rest of the page and the desk darken, and the slot's edges run along the paper's rows

#### Scenario: No WebGPU
- **GIVEN** a browser without WebGPU, so the sheet renders flat
- **WHEN** row 9 comes into focus
- **THEN** every row of the page but row 9 is shaded, and so is the desk

#### Scenario: Leaving
- **GIVEN** row 9 is in focus
- **WHEN** the focus leaves
- **THEN** the shade lifts within 250 ms

### Requirement: The pointer's intent
A line SHALL come into focus once the pointer, on that row's mark, has moved
slower than 0.35 px/ms for 70 ms. The hovered mark SHALL thicken at once.
While a line is up from the pointer, a mark SHALL take the focus once the
pointer is 22% of a row past the focused row's edge. The focus SHALL drop
240 ms after the pointer leaves the marks and the lens; for 700 ms after
that, a mark SHALL take the focus at once.

#### Scenario: Passing over the marks
- **WHEN** the pointer moves down the margin across 10 marks at 1 px/ms or faster, and leaves
- **THEN** no line comes into focus

#### Scenario: Slowing on a mark
- **WHEN** the pointer slows below 0.35 px/ms on row 9's mark and stays that slow for 70 ms
- **THEN** row 9's line comes into focus

#### Scenario: Browsing
- **GIVEN** row 9 is in focus from the pointer
- **WHEN** the pointer moves quickly to row 12's mark
- **THEN** row 12's line takes the focus at once, the text scrolling through rows 10 and 11 on its way

#### Scenario: At the edge of a row
- **GIVEN** row 9 is in focus from the pointer
- **WHEN** the pointer moves 10% of a row into row 10's mark and stops
- **THEN** row 9 stays in focus

#### Scenario: Leaving and coming back
- **GIVEN** row 9 is in focus from the pointer
- **WHEN** the pointer leaves the marks and returns 200 ms later
- **THEN** row 9 is still in focus

#### Scenario: Coming back soon after
- **GIVEN** the focus dropped 300 ms ago
- **WHEN** the pointer moves onto row 4's mark, which holds text
- **THEN** row 4's line comes into focus at once

### Requirement: Scrolling the lens
While a line is in focus, scrolling over the lens SHALL move the text
through it and SHALL NOT scroll the desk. Continuous scrolling SHALL move one
row per line height of travel and, 140 ms after it stops, settle on the
nearest row with text in the direction it moved. Each wheel notch SHALL move
to the next row with text. Past the first or last row with text, the text
SHALL move at 30% and spring back. Scrolling SHALL NOT move the caret, and
Ctrl with scrolling SHALL zoom as before.

#### Scenario: A trackpad
- **GIVEN** row 4 is in focus, and row 7 holds text
- **WHEN** the person scrolls down 3 line heights over the lens and stops
- **THEN** within 400 ms row 7's line has settled at the lens's center

#### Scenario: Settling past a blank row
- **GIVEN** row 5 is blank and row 6 holds text
- **WHEN** scrolling down stops with row 5 nearest the lens's center
- **THEN** row 6's line settles at the center

#### Scenario: A wheel notch
- **GIVEN** row 9 is in focus, row 10 is blank, and row 11 holds text
- **WHEN** the person turns a mouse wheel one notch down over the lens
- **THEN** row 11 comes into focus

#### Scenario: At the end
- **GIVEN** the last row with text is in focus
- **WHEN** the person scrolls down 2 line heights over the lens
- **THEN** the text moves less than a row, then springs back to the last row

#### Scenario: The caret stays
- **GIVEN** the caret is on row 4
- **WHEN** the person scrolls the lens to row 9
- **THEN** row 9 is in focus and the caret is still on row 4

### Requirement: The lens's readout
The lens SHALL hold a readout rail under its lines with the focused row's
readout and its actions (margin-marks spec). While a line is in focus,
nothing SHALL be drawn over the lens's lines or over the page's text, and no
card SHALL open for the focused line.

#### Scenario: Reading the rail
- **GIVEN** Repetition is chosen, and row 9 holds "rollout", used 6 times on the page
- **WHEN** row 9 comes into focus
- **THEN** the lens's rail names "rollout" and its 6 uses, and nothing covers the page's text or the lens's lines

### Requirement: Pressing the lens
While a line is in focus, the lens SHALL take the pointer, and the pointer
resting on it SHALL keep the focus up. A press on one of its lines SHALL put
the caret in that line at the column under the pointer, and the keys SHALL
then hold the focus.

#### Scenario: Placing the caret
- **GIVEN** row 9 is in focus
- **WHEN** the person clicks the lens over the tenth cell of row 10's line
- **THEN** the caret moves to row 10, column 10, and row 10's line comes into focus

#### Scenario: Resting on the lens
- **GIVEN** row 9 is in focus from the pointer
- **WHEN** the pointer moves from the marks onto the lens and stays there for 1 second
- **THEN** row 9 stays in focus

## MODIFIED Requirements

### Requirement: Bringing a line into focus
Slowing the pointer on a row's mark (the pointer's intent), or pressing
Ctrl+. (period) with the caret on a row, SHALL bring that row's line into
focus in the lens. A blank row SHALL have no focus.

#### Scenario: Hovering a mark
- **GIVEN** a 3D sheet whose row 9 holds text
- **WHEN** the pointer slows below 0.35 px/ms on row 9's mark and stays that slow for 70 ms
- **THEN** row 9's line comes into focus in the lens

#### Scenario: From the keyboard
- **GIVEN** the caret is on row 14
- **WHEN** the person presses Ctrl+.
- **THEN** row 14's line comes into focus at once

#### Scenario: A blank row
- **GIVEN** row 3 is blank
- **WHEN** the pointer slows on row 3's mark
- **THEN** nothing comes into focus

### Requirement: Moving the focus
While a line is in focus, M-n and M-p (Alt+N and Alt+P) SHALL move the caret
to the next or previous row with text from the row in focus, and M-g n and
M-g p (Alt+G, then N or P) to the next or previous row with a finding. The
focus SHALL move with the caret. At the first or last such row the caret
SHALL stay.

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

#### Scenario: After scrolling
- **GIVEN** the caret is on row 4, and the lens has been scrolled to row 9
- **WHEN** the person presses Alt+N, and row 10 holds text
- **THEN** the caret moves to row 10 and row 10's line comes into focus

### Requirement: Leaving the focus
Esc, Ctrl+G, or Ctrl+. on the focused line SHALL leave the focus. The Alt
keys SHALL act only while a line is in focus; otherwise they SHALL type as
they would without A4.

#### Scenario: Leaving
- **GIVEN** row 9 is in focus by keys
- **WHEN** the person presses Ctrl+G
- **THEN** the lens fades, the shade lifts, and nothing is in focus

#### Scenario: Typing ñ
- **GIVEN** nothing is in focus, and the caret is in a sheet on a Mac
- **WHEN** the person types Option+N, then N
- **THEN** "ñ" is typed into the sheet

### Requirement: Focus follows the caret
While a line is in focus by keys, moving the caret to another row by any
means SHALL move the focus to that row. When the pointer brings another
row's line up by its intent, the focus SHALL return to the caret's row
240 ms after the pointer leaves the marks and the lens.

#### Scenario: Arrow keys
- **GIVEN** row 9 is in focus by keys
- **WHEN** the person presses the down arrow
- **THEN** the caret moves to row 10 and row 10's line comes into focus

#### Scenario: Hovering while focused by keys
- **GIVEN** row 9 is in focus by keys
- **WHEN** the pointer slows on row 15's mark, then leaves the marks
- **THEN** row 15 comes into focus, and 240 ms after the pointer leaves, row 9 is in focus again

### Requirement: Focus motion
The lens SHALL fade in within 250 ms when a line comes into focus and fade
out within 200 ms when the focus leaves. When the focus moves, the text
SHALL settle at the lens's center within 250 ms with no overshoot. Under
reduced motion, the lens and the shade SHALL appear and disappear with no
motion, and the text SHALL jump. The sheet and the lens SHALL draw no frames
while nothing moves.

#### Scenario: Reduced motion
- **GIVEN** the system asks for reduced motion
- **WHEN** row 9 comes into focus
- **THEN** row 9's line appears in the lens at once, with no fade or scroll

#### Scenario: A long step
- **GIVEN** row 4 is in focus
- **WHEN** the focus moves to row 12
- **THEN** the text scrolls through rows 5 to 11 and settles on row 12 within 250 ms without passing it

#### Scenario: At rest
- **GIVEN** row 9's line has settled in the lens
- **WHEN** nothing changes for 1 second
- **THEN** neither the sheet nor the lens draws a frame

### Requirement: Focus follows the text
After an edit, the lens SHALL show the focused line's new text by the next
paint. If the focused row becomes blank or no longer exists, the focus SHALL
leave.

#### Scenario: Typing in a focused line
- **GIVEN** row 9 is in focus by keys
- **WHEN** the person types "now " at the caret
- **THEN** the lens shows "now " in row 9's line by the next paint

#### Scenario: Deleting the line
- **GIVEN** row 9 is the last row with text and is in focus
- **WHEN** the person deletes row 9's text
- **THEN** the focus leaves

## REMOVED Requirements

### Requirement: The hover pause
**Reason**: Replaced by The pointer's intent. A fixed wait can't tell a rest from a pass, so it brought lines up by accident and felt slow on purpose.
**Migration**: None. The pointer's intent replaces the pause.

### Requirement: The strip in 3D
**Reason**: Replaced by The lens, a single band square to the screen that the text scrolls through.
**Migration**: None.

### Requirement: Placing the strip
**Reason**: The lens sits in a fixed band, so nothing is placed above or below a slot.
**Migration**: None.

### Requirement: Joined to its slot
**Reason**: Replaced by The shade: the slot stays lit while the rest of the scene darkens, in place of a hollow, a cast shadow, and brass side faces.
**Migration**: None.

### Requirement: The strip in flat rendering
**Reason**: The lens is the same in both renderings, and The shade covers flat rendering.
**Migration**: None.

### Requirement: Related lines
**Reason**: One focus in the scene. A duplicated or restated line is reached through the readout's Go to row action instead.
**Migration**: None.

### Requirement: Block focus
**Reason**: The focus is one line. Alt+H no longer acts.
**Migration**: None.

### Requirement: The caption
**Reason**: Replaced by The lens's readout, a rail inside the lens, so no card covers the text.
**Migration**: None.

### Requirement: Pressing the strip
**Reason**: Replaced by Pressing the lens.
**Migration**: None.
