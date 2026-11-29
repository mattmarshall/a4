# Proposal

## Why

Letters can be sealed only in A4's app today, so a letter can't be reviewed
anywhere else. The platform doc's mailroom step left "a tool that seals on a
person's recorded verdict, if an outside review system makes the case for
one". That case is now made: a system that allocates a person's review time
can show one letter per slot and run a write only after that person accepts
the exact call. The mailroom gives such a system nothing to show and no way
to record the seal. This change gives it both, without letting an agent seal
its own letter.

## What Changes

- **A reviewer role for the mailroom.** `a4 mailroom --reviewer <name>
  [folder]` serves the same folder to a review system, and seals as the
  person named. Without the flag, the mailroom is unchanged: `lint_page`,
  `write_letter`, and `read_letter`, and no tool seals. With it, the mailroom
  lists three different tools and none of the agent's:
  - `list_letters` (read-only): the drafts waiting for a seal, oldest first.
    Each has its digest, its first line as a title, its size, the rows it
    uses and whether it fits, the desk's verdict, and the digest of the
    previous accepted letter, for Compare.
  - `review_letter` (read-only): a letter's exact text by digest, in any
    state, so the system can show a draft and the letter before it.
  - `seal_letter` (a write that isn't destructive): accepts or returns the
    draft whose current bytes have the given digest, with a reason when
    returning. It writes the same postmark the app writes, with the
    reviewer's name as the signer. It never replaces a postmark, and it
    refuses a letter that changed since it was shown, one over its page, a
    letter already sealed, and a return without a reason.
- **A seal binds the bytes the person saw.** The desk's `sealLetter` takes
  an expected digest and refuses when the letter's bytes no longer have it,
  so consent to seal digest D can't seal other text.
- **Records for programs.** New `a4.v1` messages in `mailroom.proto`:
  `ReviewList` (with `PendingLetter`), `LetterReview`, and `SealResult` (with
  `SealRefusal`). Each carries a readable `note`, as the mailroom's other
  records do.
- **Instructions for each role.** The reviewer role's `initialize`
  instructions say to call `seal_letter` only after the named person accepts
  that exact call, and that a seal records acceptance, not truth.
- **Docs.** The README's "Mailroom" section and `a4 --help` describe the
  reviewer role, and `docs/platform.md` records this as roadmap step 8. All
  of them describe the review system generically and name no product.

## Out of scope

- **The review system itself:** its auction, display, verdict records, and
  any adapter that registers the mailroom with it. That lives in the review
  system's own repository and consumes this change over MCP.
- **Knowing who calls.** The mailroom can't authenticate a caller over
  stdio. The reviewer role is a choice made by whoever starts the process, and
  `--reviewer` names the person a seal is recorded for. A cryptographic
  signature on postmarks is not part of this change.
- **A network transport.** The mailroom still speaks MCP over stdio only,
  and makes no network request.
- **Notifications** when a new draft arrives. A review system calls
  `list_letters` when it wants to know.
- **The app.** Its seal dialog, Letters group, and read-only sheet don't
  change; a seal made through the mailroom shows there like any other.
- **The postmark format.** No field records where a seal was made.
- **Stacks, share links, and installed plugins in the mailroom,** which the
  platform doc still lists as later.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mailroom`: the server gains a reviewer role with its own three tools,
  instructions, and records. The default role's requirements (three tools,
  no tool seals, only new letters are written) apply to that role by name,
  and the folder rule allows the reviewer role to create postmarks.

## Impact

- **Code:**
  - `cli/mailroom.ts`: the role, the three review tools, and their words.
  - `cli/a4.ts`: the `--reviewer` option and the help text.
  - `lib/desk/letters.ts`: an expected digest for `sealLetter`.
  - `lib/desk/mailroom.ts`: building the review records.
- **Protos:** `proto/a4/v1/mailroom.proto` and the generated
  `lib/gen/a4/v1/mailroom_pb.*`. The change is additive, and no existing
  message changes.
- **Tests:** `cli/mailroom.test.ts`, the desk's letters tests, and the
  `a4` command's argument tests.
- **Docs:** `README.md` ("Mailroom" and the command table) and
  `docs/platform.md` (roadmap step 8, and the mailroom step's "Still to
  come").
- **Dependencies:** none.
- **Production:** nothing changes on a4.marsh.build. The reviewer role runs
  only in the local `a4` command.
