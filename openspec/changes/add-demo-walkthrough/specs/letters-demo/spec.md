# Spec Delta

## ADDED Requirements

### Requirement: The introduction
When the demo opens, a modal deck of six A8 cards SHALL cover the dimmed desk,
in this order: one page of context, letters, the seal, delivery, this demo,
and your turn. **Next**, Enter, or the right arrow SHALL deal the next card,
and **Back** or the left arrow SHALL take one back. **Skip the
introduction**, Esc, or **Start** on the last card SHALL close the deck.
Nothing behind the deck SHALL take the pointer or the keys while it's open.

#### Scenario: Arriving
- **WHEN** the visitor opens `/demo/letters`
- **THEN** the first card, "One page of context", is shown with Next, the desk behind it is dimmed, and the draft is open beneath

#### Scenario: Stepping through
- **GIVEN** the deck shows card 2 of 6
- **WHEN** the visitor presses the right arrow twice, then Back
- **THEN** card 3 of 6 is shown

#### Scenario: Skipping
- **GIVEN** the deck shows card 1 of 6
- **WHEN** the visitor presses Esc
- **THEN** the deck closes, the desk is no longer dimmed, and the guide shows its first step

#### Scenario: Behind the deck
- **GIVEN** the deck is open
- **WHEN** the visitor clicks where Seal… is behind it, or presses Tab 20 times
- **THEN** no seal dialog opens and focus stays within the deck

### Requirement: Dealing the cards
Each card SHALL be dealt aside or taken back within 250 ms with at most one
overshoot, like the desk's other mechanical motion. Under reduced motion,
cards SHALL change with no movement. An A8 card SHALL keep the A series'
proportions, 52 by 74, at no less than 3 CSS px per mm while the window is at
least 520 px tall.

#### Scenario: A card's size
- **GIVEN** a window 1440 by 900 CSS px
- **WHEN** the introduction opens
- **THEN** each card is at least 156 by 222 CSS px, with its height 1.42 times its width, give or take 0.01

#### Scenario: Reduced motion
- **GIVEN** the system asks for reduced motion
- **WHEN** the visitor presses Next
- **THEN** the next card shows at once, with no card moving

### Requirement: The guide
After the deck closes, a guide card SHALL show the visitor's next step and
light the one button that does it. The steps SHALL be, in order: read the
draft, see what changed (**Show changes**), seal it (**Seal…**), read the
postmark (**Postmark…**), meet the next session (**Next session…**), and a
last card, "That's the loop", with **Replay intro**. Doing a step SHALL move
the guide past it and past any earlier step. Read the draft SHALL move on
with **I've read it**.

#### Scenario: Following the guide
- **GIVEN** the guide shows "See what changed", with Show changes lit
- **WHEN** the visitor chooses Show changes
- **THEN** the guide shows "Seal it", Seal… is lit, and Show changes isn't

#### Scenario: Skipping ahead
- **GIVEN** the guide shows "Read the draft"
- **WHEN** the visitor seals the draft as accepted
- **THEN** the guide shows "Read the postmark", with Postmark… lit

#### Scenario: Returning the letter
- **GIVEN** the guide shows "Seal it"
- **WHEN** the visitor returns the draft with a reason
- **THEN** the guide shows "Read the postmark"

#### Scenario: Replaying
- **GIVEN** the guide shows "That's the loop"
- **WHEN** the visitor chooses Replay intro
- **THEN** the deck opens on its first card

### Requirement: Where the guide sits
The guide card SHALL sit at the bottom-left of the desk, 16 px from its
edges, and SHALL NOT cover any sheet's page. Where that corner lacks room
for the card, it SHALL show as a tab naming its step, such as
"Guide · 2 of 5".
**Hide** SHALL fold the card into the tab, and the tab SHALL open it again.
The guide SHALL show only in the letter view, and SHALL keep its step while
the visitor is in the workbench.

#### Scenario: A wide desk
- **GIVEN** the letter view at 1920 by 1080 CSS px, with the accepted letter beside the draft
- **WHEN** the deck closes
- **THEN** the guide card shows at the bottom-left, and its box overlaps neither page's box

#### Scenario: A narrow desk
- **GIVEN** a desk whose left margin beside the pages is narrower than the guide card plus 32 px
- **WHEN** the deck closes
- **THEN** the guide shows as its tab, at most 32 CSS px tall, in the desk's bottom-left corner

#### Scenario: Off to the workbench and back
- **GIVEN** the guide shows "Seal it"
- **WHEN** the visitor chooses Workbench, then opens the draft's letter view again
- **THEN** the guide is gone in the workbench, and shows "Seal it" again in the letter view

### Requirement: The walkthrough's words
The cards and the guide SHALL be in sentence case, with each card's text at
most 30 words. They SHALL make no claim about a letter's truth, trust, or
score: the seal SHALL be described as a person's decision to accept or
return, not as a check of the letter's content.

#### Scenario: The seal card
- **WHEN** the visitor reads the third card, "A person reads, then seals"
- **THEN** it says the seal records that someone read the letter and decided, and it doesn't say the letter is true, trusted, or verified

## MODIFIED Requirements

### Requirement: The demo's note
The demo SHALL show one line saying it's the Letters demo and nothing is
saved, with **Start over** and **Leave the demo**, above the sheets in both
the letter view and the workbench. The note itself SHALL NOT list steps; the
guide does. The Pages panel SHALL NOT warn that storage is blocked.

#### Scenario: Arriving
- **WHEN** the visitor opens `/demo/letters`
- **THEN** one line reads "Letters demo · nothing is saved" with Start over and Leave the demo, and no steps are listed in it

### Requirement: Start over
**Start over**, in the demo's note and in the folder section, SHALL restore
the demo as it was on arrival, dated from the same visit time. Seals, edits,
new files and letters, and library pages made in the demo SHALL be
discarded. Once the introduction has closed, Start over SHALL NOT open it
again, and SHALL put the guide back on its first step. A reload SHALL show
the introduction again.

#### Scenario: Starting over after a seal
- **GIVEN** the visitor accepted the draft and created a new letter in the demo
- **WHEN** they choose Start over
- **THEN** the Letters list again shows the 4 sample letters, the newest a Draft, and the letter view shows the accepted letter beside the draft

#### Scenario: The walkthrough after Start over
- **GIVEN** the visitor closed the introduction, and the guide shows "Read the postmark"
- **WHEN** they choose Start over
- **THEN** no card deck opens, and the guide shows "Read the draft"

#### Scenario: A reload
- **GIVEN** the visitor closed the introduction
- **WHEN** they reload `/demo/letters`
- **THEN** the introduction opens on its first card
