# Spec Delta

## ADDED Requirements

### Requirement: Starting the reviewer role
`a4 mailroom --reviewer <name> [folder]` SHALL serve the mailroom's reviewer
role for that folder, over standard input and output as the default role is
served, and SHALL record `<name>`, trimmed, as the signer of every seal it
writes. A blank name SHALL be a usage error with exit status 2, before
anything is served. In this role, the `initialize` result SHALL offer tools
and no prompts.

#### Scenario: A blank reviewer
- **WHEN** the user runs `a4 mailroom --reviewer "  "`
- **THEN** it says the reviewer needs a name and exits with status 2

#### Scenario: Initializing the reviewer role
- **GIVEN** a mailroom started with `--reviewer "Matt"`
- **WHEN** a client sends `initialize`
- **THEN** the result names the server "a4-mailroom" and offers tools, and offers no prompts

### Requirement: Three review tools, annotated
In the reviewer role, `tools/list` SHALL list exactly `list_letters`,
`review_letter`, and `seal_letter`, each with a title, a description, and an
input schema that allows no other arguments. `list_letters` and
`review_letter` SHALL be annotated `readOnlyHint: true`. `seal_letter` SHALL be
annotated `readOnlyHint: false`, `destructiveHint: false`, and
`idempotentHint: true`. Every tool SHALL be annotated `openWorldHint: false`.

#### Scenario: Listing the review tools
- **GIVEN** a mailroom started with `--reviewer "Matt"`
- **WHEN** a client calls `tools/list`
- **THEN** it gets three tools, `list_letters` and `review_letter` with `readOnlyHint: true`, and `seal_letter` with `readOnlyHint: false` and `destructiveHint: false`

#### Scenario: Reading the annotations pessimistically
- **GIVEN** a review system that treats a tool as a read only when it is annotated `readOnlyHint: true`, and as destructive unless it is annotated `destructiveHint: false`
- **WHEN** it classifies the reviewer role's tools
- **THEN** `list_letters` and `review_letter` are reads, and `seal_letter` is a write that isn't destructive

### Requirement: The roles don't share tools
The reviewer role SHALL NOT offer `lint_page`, `write_letter`, `read_letter`,
or any prompt, and the default role SHALL NOT offer `list_letters`,
`review_letter`, or `seal_letter`. Calling another role's tool SHALL get
JSON-RPC error -32602 and change nothing.

#### Scenario: Filing a letter in the reviewer role
- **GIVEN** a mailroom started with `--reviewer "Matt"`
- **WHEN** a client calls `write_letter` with a letter that fits
- **THEN** it gets error -32602, and no file is written

#### Scenario: Prompts in the reviewer role
- **GIVEN** a mailroom started with `--reviewer "Matt"`
- **WHEN** a client calls `prompts/list`
- **THEN** the list is empty

### Requirement: What the reviewer role tells the system
In the reviewer role, the `initialize` result SHALL carry instructions that
name the reviewer and say: call `seal_letter` only after that person accepts
that exact call, with its digest and verdict; no answer means no seal; a seal
records that a person accepted or returned a letter, not that it's true; and a
seal or verdict is never a trust score.

#### Scenario: The reviewer's instructions
- **GIVEN** a mailroom started with `--reviewer "Matt"`
- **WHEN** a client sends `initialize`
- **THEN** the instructions name "Matt" and `seal_letter`, and say a seal doesn't make a letter true

### Requirement: Listing letters for review
`list_letters` SHALL return the draft letters, oldest first. Each SHALL give
its path, the digest of its current bytes, its title (its first non-blank
line, trimmed, cut to 80 characters), its size, the rows it uses and its
page's rows, the rows over its page (0 when it fits), the desk's verdict, and
`previous`: the digest of the newest accepted letter with its seal intact
that sorts before it, or empty. Beyond titles, it SHALL hold no letter text.

#### Scenario: Two drafts after an accepted letter
- **GIVEN** an accepted letter with digest P, then two drafts filed later
- **WHEN** a client calls `list_letters`
- **THEN** it lists the two drafts, oldest first, each with `previous` P, and doesn't list the accepted letter

#### Scenario: A draft over its page
- **GIVEN** a draft letter that uses 63 rows of 60
- **WHEN** a client calls `list_letters`
- **THEN** the draft is listed with 63 rows used and 3 rows over

#### Scenario: A title
- **GIVEN** a draft whose first lines are a blank line and then "HANDOFF · auth migration · 2026-11-28"
- **WHEN** a client calls `list_letters`
- **THEN** the draft's title is "HANDOFF · auth migration · 2026-11-28"

#### Scenario: Nothing to review
- **GIVEN** a folder whose letters are all accepted or returned
- **WHEN** a client calls `list_letters`
- **THEN** the result is not an error and lists no letters

### Requirement: Reviewing a letter by digest
`review_letter`, given a `digest`, SHALL return the exact text of the letter
whose current bytes have that digest, in any state, in its own content block,
with the letter's state and postmark. When only a postmark has that digest,
it SHALL say the letter changed after it was sealed, without text. When no
letter matches, it SHALL say so. A malformed digest SHALL be an error result.

#### Scenario: A draft for review
- **GIVEN** a draft letter with digest D
- **WHEN** a client calls `review_letter` with digest D
- **THEN** a content block is exactly the draft's text, and the result says it's a draft shown for review that hasn't been sealed or delivered

#### Scenario: The previous letter, for Compare
- **GIVEN** an accepted letter with digest P
- **WHEN** a client calls `review_letter` with digest P
- **THEN** a content block is exactly that letter's text, and the result gives its postmark

#### Scenario: A sealed letter that changed
- **GIVEN** an accepted letter whose postmark digest is P, and whose bytes changed after it was sealed
- **WHEN** a client calls `review_letter` with digest P
- **THEN** the result says the letter changed after it was sealed, and holds no text

#### Scenario: A malformed digest
- **WHEN** a client calls `review_letter` with the digest "sha256:abc"
- **THEN** the result is an error

### Requirement: Sealing through the reviewer role
`seal_letter`, given a `digest`, a `verdict` of "accepted" or "returned", and
an optional `reason`, SHALL seal the draft whose current bytes have that
digest. It SHALL write the postmark the app writes, beside the letter, with
the reviewer as the signer, the time it was sealed, and the parent the app
would give. It SHALL return the postmark, and SHALL NOT change the letter.

#### Scenario: Accepting a letter
- **GIVEN** a mailroom started with `--reviewer "Matt"`, and a draft with digest D that fits
- **WHEN** a client calls `seal_letter` with digest D and verdict "accepted"
- **THEN** the letter's postmark says accepted by "Matt" with digest D, the letter's bytes are unchanged, and `read_letter` in the default role delivers its text

#### Scenario: Returning a letter
- **GIVEN** a mailroom started with `--reviewer "Matt"`, and a draft with digest D
- **WHEN** a client calls `seal_letter` with digest D, verdict "returned", and the reason "Missing the rollback plan"
- **THEN** the postmark says returned with that reason, and `read_letter` in the default role doesn't deliver the letter

#### Scenario: The seal's note
- **WHEN** a client seals a letter with `seal_letter`
- **THEN** the record's note names the signer and says a seal records that a person accepted or returned the letter, not that it's true, and doesn't contain the letter's text

### Requirement: A seal binds the bytes that were shown
`seal_letter` SHALL seal only a draft whose bytes, read when the seal is
written, have the given digest. When no letter's current bytes or postmark
have that digest, it SHALL write nothing and return an error result that says
no letter has those bytes now, so the letter may have changed since it was
shown.

#### Scenario: A letter changed after it was listed
- **GIVEN** a draft listed with digest D, whose text then changed
- **WHEN** a client calls `seal_letter` with digest D and verdict "accepted"
- **THEN** no postmark is written, the letter is still a draft, and the result is an error that says no letter has those bytes now

#### Scenario: An unknown digest
- **WHEN** a client calls `seal_letter` with a well-formed digest that no letter has
- **THEN** no file is written, and the result is an error that says no letter has those bytes now

### Requirement: Seals the reviewer role refuses
`seal_letter` SHALL write nothing and return an error result for a letter that
already has a postmark (its current bytes or its postmark have the digest),
which it SHALL leave unchanged; a return without a
reason; an acceptance of a letter that uses more rows than its size holds,
giving the rows over; a malformed digest; and a verdict other than "accepted"
or "returned".

#### Scenario: A letter already sealed
- **GIVEN** a letter accepted earlier, with digest D
- **WHEN** a client calls `seal_letter` with digest D and verdict "returned" and a reason
- **THEN** the result is an error that says the letter is already sealed, and its postmark's bytes are unchanged

#### Scenario: A return without a reason
- **GIVEN** a draft with digest D
- **WHEN** a client calls `seal_letter` with digest D and verdict "returned", and no reason
- **THEN** no postmark is written, and the result is an error that asks why it's returned

#### Scenario: Accepting a letter over its page
- **GIVEN** a draft with digest D that uses 63 rows of 60
- **WHEN** a client calls `seal_letter` with digest D and verdict "accepted"
- **THEN** no postmark is written, and the result is an error that says the letter is 3 rows over the page

#### Scenario: An A6 postcard over its page
- **GIVEN** a draft named `…-deploy.a6.md` with digest D that uses 31 rows of 29
- **WHEN** a client calls `seal_letter` with digest D and verdict "accepted"
- **THEN** no postmark is written, and the result is an error that says the letter is 2 rows over the page

## MODIFIED Requirements

### Requirement: Three tools, annotated
In the default role, `tools/list` SHALL list exactly `lint_page`,
`write_letter`, and `read_letter`, each with a title, a description, and an
input schema that allows no other arguments. `lint_page` and `read_letter`
SHALL be annotated `readOnlyHint: true`. `write_letter` SHALL be annotated
`readOnlyHint: false`, `destructiveHint: false`, and `idempotentHint: false`.
Every tool SHALL be annotated `openWorldHint: false`.

#### Scenario: Listing tools
- **WHEN** a client calls `tools/list`
- **THEN** it gets three tools, `lint_page` and `read_letter` with `readOnlyHint: true`, and `write_letter` with `readOnlyHint: false` and `destructiveHint: false`

### Requirement: No tool seals or changes a letter
In the default role, the mailroom SHALL offer no tool that seals, edits,
renames, or deletes a letter, and SHALL NOT write a postmark. Agents write;
people seal. In either role, no tool SHALL edit, rename, or delete a letter,
or change a postmark.

#### Scenario: A session of calls
- **GIVEN** a folder with an accepted letter and a draft letter
- **WHEN** a client calls `lint_page`, `write_letter`, and `read_letter`
- **THEN** no postmark file was created or changed, and both existing letters' bytes are unchanged

#### Scenario: A review session
- **GIVEN** a mailroom started with `--reviewer "Matt"`, and a folder with an accepted letter and a draft letter
- **WHEN** a client calls `list_letters`, `review_letter`, and `seal_letter` on the draft
- **THEN** the only new file is the draft's postmark, and both letters' bytes and the accepted letter's postmark are unchanged

### Requirement: What the mailroom tells the agent
In the default role, the `initialize` result SHALL carry instructions that
tell the agent to file a one-page letter with `write_letter` before it
finishes a session or when its context runs low, to check drafts with
`lint_page` while rewriting, and that a person seals a letter before it is
delivered.

#### Scenario: The instructions
- **WHEN** a client sends `initialize`
- **THEN** the instructions name `write_letter` and `lint_page`, and say a person seals a letter before it is delivered

### Requirement: The letter prompt
In the default role, `prompts/list` SHALL list one prompt, `letter`, with an
optional `topic` argument. `prompts/get` for `letter` SHALL return a user
message that asks the agent to write a handoff letter from the Handoff form,
keep it within 60 rows, and file it with `write_letter`, using the topic when
one is given.

#### Scenario: Asking for a letter
- **WHEN** a client gets the prompt `letter` with the topic "auth"
- **THEN** the message holds the Handoff form, starting "HANDOFF ·", and asks the agent to file it with `write_letter` and the topic "auth"

### Requirement: Results for models and programs
Each tool result SHALL hold readable text for the model, and SHALL hold as
structured content, in proto3 JSON, an `a4.v1.PageCheck` (`lint_page`), an
`a4.v1.FiledLetter` (`write_letter`), an `a4.v1.LetterDelivery`
(`read_letter`), an `a4.v1.ReviewList` (`list_letters`), an
`a4.v1.LetterReview` (`review_letter`), or an `a4.v1.SealResult`
(`seal_letter`). The structured content of `lint_page`, `write_letter`, and
`seal_letter` SHALL NOT contain the text that was checked or sealed, and that
of `list_letters` SHALL hold no letter text beyond each letter's title.

#### Scenario: A secret in a checked page
- **WHEN** a client checks text containing the line "token: sk-test-123" with `lint_page`
- **THEN** the structured content does not contain "sk-test-123"

#### Scenario: A filed letter's record
- **WHEN** a client files a letter with `write_letter`
- **THEN** the structured content parses as an `a4.v1.FiledLetter` holding the letter's path, its digest, and its check

#### Scenario: A secret in a draft under review
- **GIVEN** a draft letter whose third line is "token: sk-test-123"
- **WHEN** a client calls `list_letters`, and then `seal_letter` on that draft
- **THEN** neither structured content contains "sk-test-123", and each parses as an `a4.v1.ReviewList` and an `a4.v1.SealResult`

### Requirement: Protocol errors
A line that isn't valid JSON SHALL get JSON-RPC error -32700. An unknown method
SHALL get -32601. Calling an unknown tool, or getting an unknown prompt, SHALL
get -32602. Arguments that don't match a tool's input schema, and file system
failures, SHALL get an error result. Notifications SHALL get no response. The
mailroom SHALL keep serving after any error.

#### Scenario: A tool that doesn't exist
- **GIVEN** a mailroom started without `--reviewer`
- **WHEN** a client calls the tool "seal_letter", and then calls `tools/list`
- **THEN** the first call gets error -32602, and `tools/list` is answered

#### Scenario: A malformed line
- **WHEN** a client sends a line that isn't JSON
- **THEN** it gets error -32700, and the mailroom keeps serving

### Requirement: Only its folder, and no network
The mailroom SHALL read files only inside its folder, SHALL NOT change any
existing file, and SHALL NOT make any network request. In the default role it
SHALL create files only as new letters in `.agents/letters/`, and in the
reviewer role only as new postmarks beside letters there.

#### Scenario: The folder after a session
- **GIVEN** a folder of context files and letters
- **WHEN** a client checks a page, files a letter, and reads the latest letter
- **THEN** the only new file is the filed letter, and every other file's bytes and modification time are unchanged

#### Scenario: The folder after a review
- **GIVEN** a mailroom started with `--reviewer "Matt"`, and a folder of context files and letters with one draft
- **WHEN** a client lists letters, reviews the draft, and accepts it
- **THEN** the only new file is the draft's postmark, and every other file's bytes and modification time are unchanged
