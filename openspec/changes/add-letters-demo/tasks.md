# Tasks

## 1. One delivery text (desk)

- [x] 1.1 Move `latestText` from `cli/letters.ts` into `lib/desk`, unchanged, and export it from `lib/desk/index.ts`. `cli/letters.ts` imports it from there. Verify:
  - the existing `a4 letters --latest` tests in `cli/a4.test.ts` pass unchanged;
  - new tests in `lib/desk/letters.test.ts` cover an accepted letter then a returned one (the text, then the note with the reason), drafts only (null), and a broken seal before an accepted letter.

## 2. Memory ports (platform and folder)

- [x] 2.1 Add `memoryPlatform()` in `lib/platform/memory.ts`, as in design decision 1:
  - a Map `keyValue` and an in-memory `HandleStore`;
  - in-process locks, and a one-tab `TabRegistry`;
  - `channel()` returns null;
  - storage with no origin private file system and no local storage;
  - `folderPicker: true`.

  Keep it out of `lib/platform/index.ts`, which the home page loads; `lib/demo` re-exports it (3.2). Have the `Workspace` constructor hand settings the platform's `keyValue` before its first snapshot. Verify with a test in `lib/platform/platform.test.ts` that stubs `localStorage`, `indexedDB`, `navigator.storage`, and `BroadcastChannel` to throw. A `Workspace` on `memoryPlatform()` must start, create a page, change a setting, and dispose without calling any of them, and its library storage must be the in-memory store.
- [x] 2.2 Add `lib/persist/folder/fs-memory.ts`, as in design decision 3: a `MemoryFolder` handle, `memoryFolderFs`, and `memoryFolderSource`. Add a "memory" adapter to `lib/persist/folder/testing/fixtures.ts`, so the existing folder contract tests run on it. Verify that `pnpm test` runs those tests, including `writeAtomic`'s `create` and `exclusive` cases and the scan and faithful-save tests, on the browser, Node, and memory adapters, and that all pass.

## 3. The sample workstream (content)

- [x] 3.1 Write `lib/content/letters-demo.ts`:
  - The texts of `sample-service`'s `AGENTS.md` and four Handoff letters on one task, in American English, generic, naming no real company or outside system. Bodies say `{date}` in the header.
  - The oldest letter's return reason.
  - The sample signers' names.
  - The line appended to break the second letter's seal.

  Verify with the tests in 3.2.
- [x] 3.2 Add `seedLettersDemo(folder, visit)` in a new `lib/demo/seed.ts`, which names, writes, seals, and breaks the sample as in design decision 4. Add `lib/demo/index.ts`, which re-exports it, `memoryPlatform`, and the memory folder. Add the `demo` layer rule to `.dependency-cruiser.cjs`. Verify with `pnpm lint:deps`, and with tests in `lib/demo/seed.test.ts`, on a memory folder and a visit of 10:00 UTC on December 1, 2026:
  - **Names and times:** the draft's name starts with "2026-12-01-0900-", and the accepted letter's with "2026-11-30-0900-", with `sealedAt` "2026-11-30T09:30:00Z".
  - **States:** `readLetters` gives Returned, Broken seal, Accepted, Draft, oldest first.
  - **Fit:** each letter uses at most 60 rows (`judgeFile`).
  - **Digests:** the accepted letter's digest is the SHA-256 of its bytes. The broken letter's postmark digest differs from its bytes. The accepted letter's parent is the broken letter's postmark digest.
  - **Delivery:** before any seal, `latestText` is the accepted letter's text. After accepting the draft, it's the draft's. After returning the draft with a reason, it's the accepted letter's text and a note naming the draft.

## 4. Read-only letter commands (workspace)

- [x] 4.1 Add `nextSession()` and `postmarkOf(path)` to `Workspace`, as in design decision 6. Neither writes. Verify with tests in `lib/workspace/workspace.test.ts`, on a folder opened through `memoryFolderSource` and seeded by `seedLettersDemo`:
  - `nextSession()` equals `latestText(readLetters(fs))`, before and after `sealLetter` on the draft;
  - `postmarkOf` gives the broken letter's two digests, and they differ;
  - a postmark file that isn't an `a4.v1.Postmark` is reported as unreadable;
  - every file's bytes and modification time are unchanged afterward.

## 5. Postmark… and Next session… (letters UI)

- [x] 5.1 Add **Postmark…** to the sealed chip in `components/SealDialog.tsx`, with a dialog showing:
  - verdict, signer, reason, and sealed time (UTC);
  - the digest, and the parent digest with the parent letter's file name when it's in the folder;
  - for a broken seal, both digests, or that the postmark can't be read.

  Its words go in `components/desk-copy.ts`. Verify:
  - `components/desk-copy.test.ts` covers the new words;
  - by hand on the seeded demo folder, the accepted letter shows the broken letter as its parent, and the broken letter shows two different digests.
- [x] 5.2 Add **Next session…** to the Letters group's head in `components/library/FolderSection.tsx`, beside New letter. It opens a read-only monospace dialog, read again when it opens and after each seal, saying "nothing would be delivered yet" when `nextSession()` is null. Verify:
  - copy tests in `components/desk-copy.test.ts`;
  - by hand in a scratch folder with an accepted letter and a newer returned one, the dialog's text equals the output of `pnpm a4 letters --latest <folder>`, compared with `diff`.
- [x] 5.3 Document Postmark… and Next session… in the README's "Letters" section, and say that `a4 letters --latest` and Next session… print the same text. Verify that the README's statements match the app by hand.

## 6. The demo workspace and route

- [x] 6.1 Add `components/workspace/demo-workspace.ts`, as in design decisions 2, 5, and 8:
  - `acquireDemoWorkspace` and `releaseDemoWorkspace` hold a singleton apart from the workbench's, and capture the visit time once per page load;
  - its start builds a `Workspace` on `memoryPlatform()` with `memoryFolderSource`, seeds a `MemoryFolder`, and opens it;
  - `startOver()` disposes the workspace and builds a new one from the same visit time;
  - the sample, the seeding, `memoryPlatform`, and `fs-memory` load through a dynamic import of `@/lib/demo`.

  Verify with a test that starting, starting over, and disposing twice leaves one live workspace, and the sample's names are unchanged after Start over.
- [x] 6.2 Give `components/Workbench.tsx` a `demo` prop (the demo's session), and have `useWorkspaceApi` in `components/workspace/useWorkspace.ts` use that session's workspace in place of the tab's. `components/LettersDemo.tsx` renders the Workbench only once the session exists, keyed by session. In the demo, once the folder is open, switch to Compare and open the draft with `openLetter`. Verify by hand at `/demo/letters`: Compare shows the accepted letter in A and the draft in B, and B is active.
- [x] 6.3 Add `app/demo/letters/page.tsx`, rendering the demo Workbench, titled "Letters demo · A4". Verify by hand: `pnpm build` then `pnpm start` serves `/demo/letters` with status 200, and `/does-not-exist` still returns 404.
- [x] 6.4 In demo mode, the folder section hides Open folder… and Close and shows Start over. The Pages panel shows no "storage is blocked" footer. Verify by hand at `/demo/letters`: the folder's tools are New file, New letter, Next session…, and Start over, and the panel has no storage warning.
- [x] 6.5 Verify by hand that the demo's signer is its own:
  - seal a letter as "Matt" at `/` in a scratch folder, then open `/demo/letters` with a full load: Seal… on the draft has an empty signer field;
  - after sealing there as "Dana", Start over and open Seal… again: the field holds "Dana";
  - after a reload, it's empty.

## 7. The guide banner

- [x] 7.1 Add the demo banner to the stage's `notice` slot, as in design decision 7. It says it's a demo and nothing is saved, lists the four steps with done marks, and offers the next step's shortcut, Start over, and Leave the demo. Leave the demo is a plain link to `/`. Its words go in a new `components/demo-copy.ts`. Verify:
  - `components/demo-copy.test.ts` covers the copy;
  - by hand, after accepting the draft, steps 1 and 2 are done and the shortcut is Postmark…; after opening Postmark… and Next session…, all 4 are done; Leave the demo opens `/` with a full page load.

## 8. Ways in, docs, and guards

- [x] 8.1 In `components/library/FolderSection.tsx`, offer **Try the Letters demo**, a plain link to `/demo/letters`, when no folder is open, both where Open folder… shows and under the "needs Chrome or Edge" note. Its words go in `components/demo-copy.ts`. Verify by hand at `/` in Chrome with no folder open, and with `showDirectoryPicker` removed to emulate a browser without one.
- [x] 8.2 Link the demo from `app/why/page.tsx`, and add a short, generic "Letters demo" paragraph to the README's "Letters" section, with the route. Verify that the link opens `/demo/letters`. Read the README and `/why` text to confirm they name no outside system.
- [x] 8.3 Add the demo's sample, seeding, `memoryPlatform`, and `fs-memory` modules to `LAZY_MODULES` in `scripts/check-bundle.ts`. Verify that `pnpm build && pnpm check:bundle` passes, and that it fails when `components/Workbench.tsx` statically imports the sample, which you then revert.
- [x] 8.4 Add `/demo/letters` to the smoke test's paths in `.github/workflows/`, beside `/` and `/why`. Verify by reading the workflow, and after deploy, in its run.

## 9. Integration checks

- [x] 9.1 Run `pnpm check` and verify that it passes: lint, tests, typecheck, proto check, build, bundle check, and element build.
- [x] 9.2 By hand in Chrome at `/demo/letters`, in 3D, with DevTools open:
  - read, then accept the draft as a typed name, and see the fold play;
  - open Postmark… and Next session…;
  - Start over, and return the draft with a reason;
  - verify that the Network panel shows no request after load;
  - verify that the Application panel's local storage, IndexedDB, and origin private file system are as they were before the demo;
  - repeat in Flat, where the seal is written without a fold.
- [ ] 9.3 By hand, with your own workbench at `/` showing a page in Single view and a folder open: open the demo, switch to Compare, and seal. Then open `/` and verify that it shows the same page in Single view with the same folder, and an unchanged library.
- [x] 9.4 Run `openspec validate add-letters-demo --strict` and verify that it passes.

## Workflow follow-up

- Commit and push. After the deploy, verify that the live `/demo/letters` loads and that the smoke test requested it.
- Archive the change, syncing its spec deltas.
