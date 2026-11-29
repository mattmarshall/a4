# Design

## Context

- **The mailroom** (`cli/mailroom.ts`) is one JSON-RPC handler,
  `createMailroom({ fs, now })`, that `cli/a4.ts` connects to stdio. Its
  three tools call the desk: `checkPage`, `fileLetter`, `deliverLatest`, and
  `deliverByDigest` in `lib/desk/mailroom.ts`. Refusals are error results
  that still carry their record (`failure(text, structuredContent)`).
- **The desk already seals.** `sealLetter(fs, path, options)` in
  `lib/desk/letters.ts` is what the app's seal dialog calls. It refuses a
  blank signer, a return without a reason, an unreadable file, and an
  acceptance over the page. It computes the parent, and writes the postmark
  with an exclusive create, so a postmark is never replaced, even across
  processes.
- **`readLetters(fs)`** returns every letter, oldest first, with its state,
  its text, and the digest of its current bytes (`ReadLetter.digest`). A
  draft's digest is known only from its bytes now; nothing records the
  digest it had when it was listed.
- **A review system's gate**, as the proposal describes it, reads MCP
  annotations pessimistically. A tool is a read only with
  `readOnlyHint: true`, and destructive unless `destructiveHint: false`. It
  runs a write only after the person accepts that exact call: the tool and
  its arguments.

## Goals / Non-Goals

**Goals:**
- An agent's mailroom can never seal, whatever it calls.
- A seal through the mailroom is the same postmark, with the same refusals,
  as a seal in the app.
- Accepting the call `seal_letter(D, accepted)` can seal only the bytes
  whose digest is D.

**Non-Goals:**
- Telling one caller from another inside a process. The role is the
  boundary.
- Changing what `read_letter` delivers. A session still starts only from an
  accepted letter.

## Decisions

### 1. The role is chosen when the process starts

`--reviewer <name>` selects the reviewer role. `createMailroom` takes
`role: { kind: "agent" } | { kind: "reviewer"; signer: string }`, and the tool
table, the instructions, and `prompts/list` come from the role.

- **Why:** the agent's mailroom is registered in the repository's MCP
  configuration, which the agent can read. Anything that unlocks sealing in
  that process, such as a secret argument, an environment variable, or a
  tool the agent can see, would be within the agent's reach. A second
  process, which a review system starts for one person, keeps "agents
  write, people seal" a property of what each process offers.
- **Rejected:**
  - a `seal_letter` in the default role, gated by a token: the token would
    sit in a configuration the agent reads;
  - a separate `a4 reviewroom` command: it would be the same server, with a
    second name to document and test;
  - one role with all six tools: the review system would gain `write_letter`,
    and the agent would see `seal_letter`.

### 2. The signer comes from the flag, not the call

`seal_letter` takes `digest`, `verdict`, and `reason`, but never a signer.

- **Why:** the person who accepts is the one the review system serves, so
  their name belongs to the process. A proposed call can't name someone else.
- **Trade-off:** one mailroom process records seals for one person. A
  system that serves several people starts one per person.

### 3. Seals bind to bytes through the desk

`SealOptions` gains `expectedDigest?: string`. `sealLetter` compares it with
the digest of the bytes it reads, and refuses with the new `SealRefusal`
"changed" before it writes anything. The app doesn't pass it, so the app's
behavior is unchanged.

- **The mailroom resolves a digest to a path** with `readLetters`:
  - it takes the oldest draft whose current bytes have the digest;
  - with none, when a letter with that digest (its current bytes or its
    postmark) has a postmark sidecar, the refusal is "already sealed";
  - otherwise, the refusal is "no letter has those bytes now".
  - It then calls `sealLetter` with that `expectedDigest`, so the check is
    made on the bytes read at the moment of sealing, not at listing time.
- **The same bytes filed twice** are two drafts with one digest. The oldest
  is sealed, and the other is listed again. Accepting it again is the
  person's choice.
- **Rejected:** comparing in the mailroom only. The file could change
  between the mailroom's read and the desk's read.

### 4. A separate `review_letter`, not a wider `read_letter`

`read_letter` stays what a session starts from: it returns only accepted
letters. `review_letter` returns any letter's text by the digest of its
current bytes. It exists only in the reviewer role, so an agent never reads
an unsealed draft as a handoff.

- **A digest that only a postmark holds** (the bytes changed after the seal)
  returns no text: showing the new bytes under the old digest would
  misrepresent what was sealed.

### 5. `list_letters` lists drafts only

Accepted and returned letters are done, and a broken seal needs a person in
A4, not another seal. `previous` follows the postmark's `parent` rule (the
newest accepted letter with its seal intact that sorts before it), so the
display's Compare pairs the same letters the app does.

- **The title** is the first non-blank line, trimmed, cut to 80 characters,
  one page row. It's the only letter text in the list, because a review
  system needs a title for each item it proposes. A letter written from the
  Handoff form starts "HANDOFF · <workstream> · <date>".

### 6. Records

These go in `proto/a4/v1/mailroom.proto`. They are additive, built in
`lib/desk/mailroom.ts`, and generated with `pnpm proto`:

```proto
message ReviewList    { repeated PendingLetter letters = 1; string note = 2; }
message PendingLetter { Letter letter = 1; string digest = 2; string title = 3;
                        uint32 page_rows = 4; uint32 over_by = 5;
                        Verdict verdict = 6; string previous = 7; }
message LetterReview  { bool found = 1; Letter letter = 2; string digest = 3;
                        string text = 4; string note = 5; }
message SealResult    { bool sealed = 1; string path = 2; Postmark postmark = 3;
                        SealRefusal refusal = 4; uint32 over_by = 5; string note = 6; }
enum SealRefusal { SEAL_REFUSAL_UNSPECIFIED = 0; SEAL_REFUSAL_NO_LETTER = 1;
                   SEAL_REFUSAL_ALREADY_SEALED = 2; SEAL_REFUSAL_NO_REASON = 3;
                   SEAL_REFUSAL_OVER_PAGE = 4; }
```

- **`PendingLetter`** carries the analysis `Verdict`, not a whole
  `PageCheck`, so no repeated terms from the letter's text reach the list.
- **`Letter.rows_used` and `Letter.paper`** already give the rows and size.
- **"changed" folds into `SEAL_REFUSAL_NO_LETTER`.** A changed draft and an
  unknown digest look the same from the bytes there now.

### 7. Annotations

- **`seal_letter`:**
  - `readOnlyHint: false` and `destructiveHint: false`: it adds a postmark
    and never replaces anything;
  - `idempotentHint: true`: a second identical call is refused and writes
    nothing.
- **`verdict`** is a JSON Schema enum of "accepted" and "returned", the
  words the desk uses for `SealVerdict`.

### 8. Copy

- **The words** for the reviewer instructions and the three tools' notes go
  beside the existing ones in `cli/mailroom.ts`. The note for a seal says
  what the app's seal dialog says: a seal records acceptance, not truth.
- **One `plural`:** `cli/mailroom.ts` still defines its own `plural`. It
  switches to the shared one in `components/analysis-copy.ts`, which the
  `a4` command can already import.

## Risks / Trade-offs

- **[Risk] Whoever starts the process decides the role.** An agent with a
  shell could run `a4 mailroom --reviewer "Matt"` itself and seal its own
  letter. → The mailroom can't prevent that: an agent with a shell can also
  write a postmark file by hand. The postmark's signer "identifies; doesn't
  authenticate", as the letters spec already says. The README says so, and
  says to grant shell access accordingly. A cryptographic signature is out
  of scope.
- **[Risk] A letter changes after the desk reads it, before the postmark is
  written.** → The postmark records the digest of the bytes that were
  read. Changed bytes then read as a broken seal, never as an accepted
  letter with other text. This is the app's existing behavior.
- **[Risk] A review system shows a stale list.** → `seal_letter` binds to
  bytes, so a stale item can only fail. It can never seal other text.
- **[Trade-off] No notification of new drafts.** Systems call `list_letters`
  when they're ready, which suits slot-based review. A
  `notifications/resources/list_changed` feed can follow if one asks for it.

## Migration Plan

- The change is additive, with nothing to migrate.
- The default role's tools, instructions, and records are unchanged, so
  existing agent registrations keep working.
- Rollback is a revert. Postmarks written through the reviewer role are
  ordinary postmarks and stay valid.
