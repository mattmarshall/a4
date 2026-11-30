# Spec Delta

## ADDED Requirements

### Requirement: Showing a postmark
A letter with a postmark SHALL offer **Postmark…**, which shows the
postmark's verdict, signer, reason, the time it was sealed (UTC), its digest,
and its parent digest, with the parent letter's file name when that letter
is in the folder. Showing it SHALL NOT change any file.

#### Scenario: An accepted letter's postmark
- **GIVEN** `2026-11-25-0930-auth.md` is accepted by "Matt", and its parent is the digest of `2026-11-24-1700-auth.md`
- **WHEN** the person opens Postmark… on it
- **THEN** it shows Accepted, "Matt", a digest starting with "urn:a4:letter:sha256:", and "2026-11-24-1700-auth.md" as the parent

### Requirement: A broken seal's postmark
For a letter whose seal is broken, Postmark… SHALL show the postmark's digest
beside the digest of the letter's current bytes, or say that the postmark
can't be read.

#### Scenario: Edited after sealing
- **GIVEN** an accepted letter that another editor changed afterward
- **WHEN** the person opens Postmark… on it
- **THEN** it shows the postmark's digest and the letter's current digest, and they differ

#### Scenario: An unreadable postmark
- **GIVEN** a letter whose postmark file is not a valid `a4.v1.Postmark`
- **WHEN** the person opens Postmark… on it
- **THEN** it says the postmark can't be read

### Requirement: What the next session receives
When the open folder has letters, the Letters group SHALL offer **Next
session…**, which shows, read-only, exactly the text `a4 letters --latest`
prints for that folder. When nothing would be delivered, it SHALL say so
instead. It SHALL reflect seals made since it opened.

#### Scenario: A returned letter after an accepted one
- **GIVEN** an accepted letter, then a newer letter returned with the reason "Missing the rollback plan"
- **WHEN** the person opens Next session…
- **THEN** it shows the accepted letter's text, then a note naming the returned letter and "Missing the rollback plan", the same text `a4 letters --latest` prints

#### Scenario: Only drafts
- **GIVEN** a folder whose only letter is a draft
- **WHEN** the person opens Next session…
- **THEN** it says nothing would be delivered yet

#### Scenario: After accepting the newest letter
- **GIVEN** an accepted letter and a newer draft
- **WHEN** the person accepts the draft and opens Next session…
- **THEN** it shows the draft's text

## MODIFIED Requirements

### Requirement: The signer
The first seal in a browser SHALL ask for the signer's name, and A4 SHALL
remember it in that browser for later seals, where it can be changed. A seal
SHALL NOT be written without a non-blank name. In the Letters demo, the name
SHALL be remembered only until the visitor reloads or leaves the demo, and
SHALL NOT be filled in from a name remembered outside it.

#### Scenario: The second seal
- **GIVEN** the person sealed a letter as "Matt" earlier in this browser
- **WHEN** they open Seal… on another letter
- **THEN** the signer field already holds "Matt"

#### Scenario: The first seal in the demo
- **GIVEN** the person sealed a letter as "Matt" in their own workbench
- **WHEN** they open Seal… on the draft in the Letters demo
- **THEN** the signer field is empty
