# desk-style Specification

## Purpose

Sets A4's art deco desk style, so objects on the desk and the readouts about
the page share one look: brass and black lacquer, jewel-tone data colors,
stepped geometry, engraved capitals, lamp light, and mechanical motion.

## Requirements

### Requirement: Palette tokens
The painter's palette SHALL hold the desk style's colors: lacquer; brass
light, mid, and dark; ivory; the highlight; and the data colors jade, lapis,
amethyst, lilac, vermilion, coral, and pewter. The app's CSS SHALL read them
as `--a4-deco-*` custom properties generated from that palette, the same in
the light and dark themes.

#### Scenario: One palette
- **WHEN** the palette test lists the generated custom properties
- **THEN** each desk style color appears once, as `--a4-deco-<name>`, with the palette's value

### Requirement: Data colors
Marks SHALL use the data colors as follows:
- Shape: prose jade, structured brass, heading lapis.
- Cost: strong vermilion, moderate coral, plain pewter.
- Repetition: strong amethyst, moderate lilac, plain pewter.
- Changes: changed lapis, unchanged pewter.

Each SHALL have a contrast ratio of at least 3:1 against the paper, except
pewter.

#### Scenario: Readable marks
- **WHEN** the palette test measures each data color except pewter against the paper color
- **THEN** every ratio is at least 3:1

### Requirement: Ornament
Desk objects and the cards about the page SHALL use the desk style's
ornament: a stepped bezel or stepped corners, a double brass hairline rule
for edges and dividers, a lozenge for a finding, and a chevron for
direction. Text in a card SHALL sit on the app theme's surface color.

#### Scenario: A row card
- **WHEN** a row card opens in the dark theme
- **THEN** it has stepped corners and a double brass edge, its lozenges mark its findings, and its text is on the dark theme's surface

### Requirement: Engraved type
Engraved labels, such as the reel's names, SHALL use a geometric display face
in capitals, letter-spaced at least 0.08em. The face SHALL be served by the
app with its other fonts, never from a third-party host. Running text in
cards SHALL stay in the app's sans face, and accessible names SHALL stay in
sentence case.

#### Scenario: The reel's names
- **WHEN** the reel shows "Repetition"
- **THEN** it reads REPETITION in the display face, and its select option is named "Repetition"

#### Scenario: No third-party font request
- **WHEN** the workbench loads with the reel
- **THEN** no request goes to a host other than the app's own for fonts

### Requirement: Lamp light
Metal rendered in 3D SHALL take its highlight from the desk lamp's direction
(the sheet's `light` azimuth), so the reel and the paper are lit alike.

#### Scenario: Moving the lamp
- **WHEN** the person sets the light to 90° in the pose panel
- **THEN** the reel's highlights move to match the paper's

### Requirement: Mechanical motion
Mechanical motion, such as the reel's roll, SHALL settle within 250 ms with
at most one overshoot. Under reduced motion, it SHALL move with no easing or
overshoot.

#### Scenario: Reduced motion
- **GIVEN** the system asks for reduced motion
- **WHEN** the reel moves to the next stack
- **THEN** it moves there directly, with no overshoot
