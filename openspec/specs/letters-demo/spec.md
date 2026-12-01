# letters-demo Specification

## Purpose

A Letters demo on the hosted A4 that anyone can open in any browser: a
built-in sample repository whose letters show every state, where a visitor
reviews and seals a draft and sees what the next session receives, with
nothing stored and nothing sent.

## Requirements

### Requirement: The demo's route
`/demo/letters` SHALL open the workbench on the Letters demo. The demo SHALL
work in any browser that runs the workbench, including browsers without a
folder picker, and SHALL need no folder, account, or install.

#### Scenario: A browser without a folder picker
- **GIVEN** a browser without a folder picker
- **WHEN** the visitor opens `/demo/letters`
- **THEN** the Pages panel shows the folder "sample-service" with its Letters group

### Requirement: The sample repository
The demo's folder SHALL be named `sample-service` and hold an `AGENTS.md` and
four letters in `.agents/letters/` about one task. From oldest to newest,
the letters SHALL be: returned with a reason, then accepted and later edited
so its seal is broken, then accepted, then a draft. Each letter SHALL use at
most 60 rows of the A4 page.

#### Scenario: The Letters group on arrival
- **WHEN** the visitor opens `/demo/letters`
- **THEN** the Letters group lists four letters, newest first, marked Draft, Accepted, Broken seal, and Returned

#### Scenario: Every sample letter fits
- **WHEN** each sample letter is measured on the A4 Terminal grid
- **THEN** each uses at most 60 of its 60 rows

### Requirement: The sample's seals are real
The sample's postmarks SHALL be the same `a4.v1.Postmark` records, with the
same digests, that sealing writes anywhere in A4. The returned and accepted
letters' digests SHALL match their bytes. The broken letter's postmark SHALL
hold the digest of its text as accepted, which differs from its current
bytes.

#### Scenario: The accepted letter's digest
- **WHEN** the accepted sample letter's postmark is read
- **THEN** its digest is "urn:a4:letter:sha256:" followed by the SHA-256 of the letter's current bytes, in 64 lowercase hexadecimal digits

#### Scenario: The broken letter's digest
- **WHEN** the broken sample letter's postmark is read
- **THEN** its digest differs from the SHA-256 of the letter's current bytes

### Requirement: The sample's dates follow the visit
The sample's letter names and seal times SHALL be set from the visit's time
in UTC. The newest letter SHALL be named for 1 hour before the visit, each
earlier letter for 1 day before the next, and each seal SHALL be dated 30
minutes after its letter's name.

#### Scenario: A visit on December 1
- **GIVEN** the visit starts at 10:00 UTC on December 1, 2026
- **WHEN** the demo opens
- **THEN** the draft's name starts with "2026-12-01-0900-", and the accepted letter's starts with "2026-11-30-0900-" and its postmark's `sealedAt` is "2026-11-30T09:30:00Z"

### Requirement: The demo opens on the draft
On arrival, the demo SHALL show the letter view, with the accepted letter
beside the draft and the draft active. In the workbench, they SHALL be in
slots A and B. The draft SHALL be editable, and the accepted letter
read-only, as with any folder.

#### Scenario: Arriving
- **GIVEN** the visit starts at 10:00 UTC on December 1, 2026
- **WHEN** the visitor opens `/demo/letters`
- **THEN** the letter view shows the accepted letter captioned "Accepted · Nov 30 · Dana" beside the draft captioned "Draft · Dec 1", and the draft is active

### Requirement: Nothing in the demo is stored
The demo SHALL keep its library, folder, drafts, slots, and settings in
memory only. It SHALL NOT write to local storage, IndexedDB, or the origin
private file system, and SHALL NOT exchange messages with other tabs.
Reloading the demo SHALL start it over.

#### Scenario: Reloading after a seal
- **GIVEN** the visitor accepted the draft in the demo
- **WHEN** they reload `/demo/letters`
- **THEN** the draft is a Draft again, and the browser's local storage, IndexedDB, and origin private file system hold nothing written by the demo

### Requirement: The visitor's own workbench is untouched
Opening, using, and leaving the demo SHALL NOT change the visitor's own
library pages, trash, open or remembered folder, remembered slots, or
settings, in this tab or any other.

#### Scenario: Back at the workbench
- **GIVEN** the visitor's own workbench shows page "Brief" in Single view with the folder "a4" open
- **WHEN** they open the demo, switch to Compare, seal the draft, and then open `/`
- **THEN** their workbench shows "Brief" in Single view with the folder "a4" open, and their library is unchanged

### Requirement: No folder on the device
The demo SHALL NOT read or write any folder on the device. Its folder section
SHALL NOT offer Open folder… or Close, and SHALL offer **Start over** in
their place.

#### Scenario: The demo's folder tools
- **WHEN** the visitor looks at the folder section in the demo
- **THEN** it offers New file, New letter, and Start over, and doesn't offer Open folder… or Close

### Requirement: Demo text stays on the device
A4's code SHALL make no network request after the demo has loaded, while
reading, editing, sealing, or starting over. The host MAY add a page-load
analytics beacon outside A4's code, which reports load timings. No request,
from A4 or the host's beacon, SHALL carry letter text, the signer's name, or
a return reason.

#### Scenario: Sealing sends nothing
- **WHEN** the visitor accepts the draft in the demo
- **THEN** A4 makes no network request

#### Scenario: The host's analytics beacon
- **GIVEN** the host adds a page-load analytics beacon to the site
- **WHEN** the visitor opens the demo, reads the draft, and accepts it as "Dana"
- **THEN** every request after the app has loaded is the host's beacon, and none carries letter text or "Dana"

### Requirement: The demo's note
The demo SHALL show one line saying it's the Letters demo and nothing is
saved, with **Start over** and **Leave the demo**, above the sheets in both
the letter view and the workbench. It SHALL NOT list steps. The Pages panel
SHALL NOT warn that storage is blocked.

#### Scenario: Arriving
- **WHEN** the visitor opens `/demo/letters`
- **THEN** one line reads "Letters demo · nothing is saved" with Start over and Leave the demo, and no steps are listed

### Requirement: Start over
**Start over**, in the demo's note and in the folder section, SHALL restore
the demo as it was on arrival, dated from the same visit time. Seals, edits,
new files and letters, and library pages made in the demo SHALL be discarded.

#### Scenario: Starting over after a seal
- **GIVEN** the visitor accepted the draft and created a new letter in the demo
- **WHEN** they choose Start over
- **THEN** the Letters list again shows the 4 sample letters, the newest a Draft, and the letter view shows the accepted letter beside the draft

### Requirement: Leaving the demo
**Leave the demo**, in the demo's note, SHALL open the visitor's own workbench
at `/`, as they left it. Every link from the demo to another page, including
the A4 mark and the Help menu's links, SHALL load that page in full, and no
page SHALL be fetched before its link is chosen.

#### Scenario: Leaving
- **WHEN** the visitor chooses Leave the demo
- **THEN** the browser opens `/` and shows the visitor's own pages

#### Scenario: The A4 mark in the demo's workbench
- **GIVEN** the visitor chose Workbench in the demo
- **WHEN** 10 seconds pass with the A4 mark in view
- **THEN** no request for `/` has been made, and choosing the A4 mark loads `/` in full

### Requirement: Ways into the demo
The Pages panel SHALL offer **Try the Letters demo** whenever no folder is
open, including in browsers without a folder picker, and the `/why` page
SHALL link to the demo. Each SHALL open `/demo/letters`.

#### Scenario: No folder open
- **GIVEN** the workbench at `/` with no folder open
- **WHEN** the visitor chooses Try the Letters demo in the Pages panel
- **THEN** the browser opens `/demo/letters`

#### Scenario: A browser without a folder picker
- **GIVEN** a browser without a folder picker
- **WHEN** the visitor opens the Pages panel at `/`
- **THEN** it says opening a folder needs Chrome or Edge, and offers Try the Letters demo
