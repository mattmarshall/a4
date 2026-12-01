# margin-reel Specification

## Purpose

Chooses the margin stack with a native select, mirrored by an art deco reel:
an endless cylinder of stack names that rolls front to back, turned by hand
or by a knob on its end.

## Requirements

### Requirement: The stack select
The workbench SHALL offer a native select labeled "Margin shows", with Shape,
Cost, Repetition, and Changes. It SHALL be the control that keyboards, screen
readers, and touch use, and SHALL always work, with or without the reel.

#### Scenario: Choosing from the keyboard
- **GIVEN** the "Margin shows" select has focus
- **WHEN** the person presses the down arrow
- **THEN** the next stack is chosen, and the reel rolls to it

### Requirement: The reel
Beside the select, a reel SHALL show the stack names on an endless cylinder
whose axis runs across the window, so it rolls front to back. The chosen name
SHALL sit centered in a window, with its neighbors foreshortened above and
below, and a knurled knob SHALL turn on the cylinder's right end. The reel
SHALL be hidden from assistive technology, which uses the select.

#### Scenario: At rest
- **GIVEN** Cost is chosen
- **WHEN** the person looks at the reel
- **THEN** "Cost" sits centered in the window, with "Shape" above and "Repetition" below, foreshortened

### Requirement: Turning the reel
Dragging the reel or its knob up or down, or scrolling over it, SHALL turn it
by the same distance, at the drag's or the wheel's own speed, so a fast
scroll spins it past several names. Clicking the name above or below SHALL
roll it one stack. It SHALL wrap, so past Changes comes Shape, and SHALL come
to rest centered on a name, chosen in the select.

#### Scenario: Wrapping around
- **GIVEN** Changes is chosen
- **WHEN** the person scrolls down over the reel by one name's height
- **THEN** the reel rolls forward to Shape, and the select shows Shape

#### Scenario: A fast scroll
- **GIVEN** Shape is chosen
- **WHEN** the person flicks the wheel down by five names' height in a quarter of a second
- **THEN** the reel spins past five names as fast as the wheel moves, and comes to rest on Cost

#### Scenario: Turning the knob
- **GIVEN** Shape is chosen
- **WHEN** the person drags the knob down by one name's height
- **THEN** the reel and the knob turn together, and Cost is chosen

### Requirement: The reel stays out of the way
The reel SHALL stop when the drag or the wheel stops, apart from settling on
a name, and SHALL settle within 250 ms. While it turns, only the reel SHALL
move: the stack, the marks, and the select SHALL change once it comes to
rest. A wheel gesture that began outside the reel SHALL keep scrolling the
desk when the pointer passes over the reel.

#### Scenario: Spinning past names
- **GIVEN** Shape is chosen
- **WHEN** the person spins the reel past Cost and Repetition and it comes to rest on Changes
- **THEN** the marks change once, from Shape to Changes, and never show Cost or Repetition

#### Scenario: Scrolling the desk past the reel
- **GIVEN** the person is scrolling the desk with the wheel
- **WHEN** the pointer passes over the reel mid-scroll
- **THEN** the desk keeps scrolling, and the reel doesn't turn

### Requirement: Rendering the reel
With WebGPU, the reel SHALL be rendered in 3D in the desk style: brass,
black lacquer, and engraved ivory names, lit from the desk lamp's direction.
Without WebGPU, it SHALL be drawn in 2D with the same layout and colors.
Under reduced motion, it SHALL move between names without easing or
overshoot.

#### Scenario: No WebGPU
- **GIVEN** a browser without WebGPU
- **WHEN** the workbench opens
- **THEN** the reel is drawn in 2D, and turning it chooses stacks as in 3D

### Requirement: Loading the reel
The reel's renderer SHALL load on first use and SHALL NOT be part of the
home page's first load. Until it loads, or if it fails to, the select SHALL
work alone.

#### Scenario: The first load
- **WHEN** the home page's first load is measured after a build
- **THEN** it holds none of the reel's renderer

### Requirement: Where the reel sits
The reel, the select, and the Markers select SHALL sit together at the
desk's bottom left in the workbench, clear of the sheets' captions and the
desk tools, with the lens legend above them. They SHALL NOT appear in focus
mode or in the letter view.

#### Scenario: Focus mode
- **WHEN** the person turns on focus mode
- **THEN** the reel and both selects are hidden, and the marks stay as they were
