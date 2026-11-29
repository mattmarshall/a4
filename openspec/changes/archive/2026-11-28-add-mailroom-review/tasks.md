# Tasks

## 1. A seal bound to bytes (desk)

- [x] 1.1 Add `expectedDigest?: string` to `SealOptions` and the "changed" `SealRefusal` in `lib/desk/letters.ts`. `sealLetter` refuses before writing when the bytes it reads have another digest. Verify with tests in `lib/desk/letters.test.ts`: a matching digest seals; a letter edited after its digest was taken is refused, and no postmark is written; omitting the option behaves as before.

## 2. Records

- [x] 2.1 Add `ReviewList`, `PendingLetter`, `LetterReview`, `SealResult`, and `SealRefusal` to `proto/a4/v1/mailroom.proto`, as in design decision 6, with comments in the file's style. Regenerate with `pnpm proto`. Verify that `pnpm proto:check` passes, including the breaking-change check, and that no existing message changed.
- [x] 2.2 Build the review records in `lib/desk/mailroom.ts`:
  - `reviewList(letters)`: drafts only, oldest first, each with its title, verdict, rows over, and `previous`;
  - `reviewByDigest(letters, digest)`: text only when the current bytes match;
  - `sealByDigest(fs, letters, digest, options)`: resolves the digest as in design decision 3, and maps desk refusals to `SealRefusal`.

  Verify with tests in `lib/desk/mailroom.test.ts` for each scenario of "Listing letters for review", "Reviewing a letter by digest", "A seal binds the bytes that were shown", and "Seals the reviewer role refuses". The same bytes filed twice seal the oldest draft.

## 3. The reviewer role (mailroom)

- [x] 3.1 Give `createMailroom` a role, as in design decision 1. The default role's tools, instructions, prompts, and records stay byte-for-byte the same. The reviewer role lists `list_letters`, `review_letter`, and `seal_letter`, with the annotations in design decision 7 and input schemas that allow no other arguments, and no prompts. Verify with `cli/mailroom.test.ts`:
  - every existing test still passes unchanged;
  - new tests cover "Starting the reviewer role" (the `initialize` capabilities), "Three review tools, annotated" (including the pessimistic classification), and "The roles don't share tools" (-32602 both ways, with no file written).
- [x] 3.2 Write the reviewer role's instructions and each tool's readable text and `note`, next to the default role's words. Switch `cli/mailroom.ts` to the shared `plural` from `components/analysis-copy.ts`. Verify with tests for "What the reviewer role tells the system", "The seal's note", and a secret on a draft's third line never reaching `list_letters`' or `seal_letter`'s structured content.
- [x] 3.3 Verify the folder rules with tests in `cli/mailroom.test.ts`. "A review session" and "The folder after a review": the only new file is the draft's postmark, and every other file's bytes and modification time are unchanged. Accepting a draft through the reviewer role and then calling `read_letter` in a default-role mailroom on the same folder delivers exactly its text.

## 4. The command

- [x] 4.1 Add `--reviewer <name>` to `a4 mailroom` in `cli/a4.ts`. A blank name is a usage error with exit status 2, and `--reviewer` on any other command is a usage error. Update the help text: the reviewer role, its three tools, and that the default role still seals nothing. Verify with tests in `cli/a4.test.ts` for the blank name and for `--reviewer` on `a4 lint`, and by running `pnpm a4 mailroom --reviewer "Test"` against a scratch folder with one `initialize` and one `tools/list` line on stdin.

## 5. Docs

- [x] 5.1 Add a "Reviewing through another system" part to the README's "Mailroom" section and to its command table. Cover:
  - how to start the role;
  - the three tools and what each returns;
  - that the review system must run `seal_letter` only after the person accepts that exact call;
  - that a seal records acceptance, not truth;
  - that whoever starts the process chooses the role, so an agent with a shell isn't kept from sealing.

  Name no product. Verify that the documented command runs as written, and read the changed docs to confirm they describe the review system only generically.
- [x] 5.2 In `docs/platform.md`, add roadmap step 8, `add-mailroom-review`, and update the mailroom step's "Still to come" and "With a harness, router, or review queue". Verify the same way that it names no product, and that its relative links resolve.

## 6. Integration

- [x] 6.1 Run `pnpm check` and verify that it passes. Then, on a scratch folder of throwaway letters:
  - file a draft in the default role;
  - in a reviewer-role process, list it, review it, and accept it;
  - deliver it with `pnpm a4 letters --latest`;
  - edit a second draft after listing it, and confirm its seal is refused.

  Delete the scratch folder afterward.

## Workflow follow-up

- The review system's adapter, which registers `a4 mailroom --reviewer` as a bidder, proposes `seal_letter` calls, and shows letters through `review_letter`, is built in that system's own repository after this change lands.
- Archive the change after review, syncing its `mailroom` delta.
