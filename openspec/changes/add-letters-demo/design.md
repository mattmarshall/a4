# Design

## Context

See proposal.md for why. What shapes the approach:

- **Everything a `Workspace` stores comes from its `Platform`.** That covers
  the library backend (`DeviceStorage`), settings and autosave drafts
  (`keyValue`, which the constructor hands to `setSettingsStorage`),
  remembered folder handles (`handles`), tab liveness (`tabs`), and
  cross-tab messages (`channel`). `browser-workspace.ts` builds one with
  `browserPlatform()`, and tests use `testing/fakes.ts`.
- **Folders arrive through a `FolderSource<H>`.** `FolderAccess` remembers the
  folder through `FolderRegistry`, keeps drafts in a journal on the
  platform's `keyValue`, and serves files through a `FolderFs`. That interface
  is four methods: `entries`, `stat`, `readBytes`, `writeAtomic`. Its adapters
  share contract tests (`lib/persist/folder/testing/fixtures.ts`).
- **The letter logic is in `lib/desk`.**
  - `sealLetter(fs, path, { verdict, reason, signer, now })` writes a real
    postmark, with the parent worked out from the folder.
  - `readLetters` and `latestDelivery` list letters and pick the one to
    deliver.
  - Only the text that `a4 letters --latest` prints is not in `lib/desk`: it
    is `latestText` in `cli/letters.ts`, which imports Node modules.
- **Opening a letter in Compare beside the one before it** is the
  Workbench's `openLetter`. Seal… and the sealed chip are in
  `components/SealDialog.tsx`. Share links already show pages read-only
  through the stage's `notice` slot (`SharedBanner`).
- **Settings storage is module-level.** `setSettingsStorage` swaps the store
  for the whole page.
- **The bundle check** (`scripts/check-bundle.ts`) keeps listed modules out of
  the home page's first load.

## Goals / Non-Goals

**Goals:**
- Keep the demo isolated by construction: it uses no browser storage port at
  all, rather than special cases in code that does.
- Run the demo's letters through the same desk, folder, seal, and Compare
  code as a real folder, so the demo shows A4 as it is.
- Add nothing to `/`'s first load except the entry link.

**Non-Goals:**
- A general "sandbox mode" for the whole workbench, or demos of other
  features.
- Resuming the demo, or importing the sample into a real library.
- Changes to the mailroom, the CLI's output, or `a4.v1`.

## Decisions

**1. A route with its own workspace on an in-memory platform.**
`/demo/letters` renders the Workbench with a demo workspace built on
`memoryPlatform()`, a new production platform:
- `keyValue` is a Map.
- `handles` is an in-memory `HandleStore`.
- `locks` are in-process, and `tabs` knows only this tab.
- `channel()` returns null.
- `storage` reports no origin private file system and no local storage, so
  the library opens its in-memory store.
- `folderPicker` is true, so `FolderAccess` accepts the demo's folder.

Settings, drafts, the signer's name, and slots then live in that Map, and
nothing reaches the visitor's real storage or other tabs. It lives in
`lib/platform/memory.ts`, outside the platform's index, which the home page
loads. The demo reaches it through `lib/demo` (Decision 4).

The `Workspace` hands settings its `keyValue` in its constructor, before its
first snapshot reads a setting. Until this change it did so only in
`start()`, so that first read fell back to the browser's local storage.
- *Alternative: an ephemeral folder inside `/`, like the share view.* This
  needs special cases in `FolderAccess` (don't remember the folder),
  the journal, the remembered slots, the signer, and every setting the demo
  changes (opening a letter switches to Compare). Each special case is a
  place to leak into the visitor's state, and the demo would have no link
  of its own.

**2. Full page loads in and out of the demo.**
Settings storage is module-level and `acquireWorkspace` is a page singleton.
So the entry links, Leave the demo, and the `/why` link are plain anchors,
not client-side navigation, and the two workspaces never share a page. The
demo has its own store (`holdDemo`, `releaseDemo`, `currentDemo`). The
Workbench takes the demo's session as a prop and uses its workspace in place
of the tab's.

The demo route renders the Workbench only once that session exists. The
Workbench reads settings while it renders (layout, lens, the signer), and
until a demo workspace exists those reads would fall back to the visitor's
local storage. It's keyed by session, so Start over mounts it afresh.
Leaving the demo also resets settings to the browser's storage, so a page
reached by client-side navigation never reads the demo's.

**3. An in-memory `FolderFs` in production code.**
`lib/persist/folder/fs-memory.ts` adds:
- a `MemoryFolder` handle: a name, a path → bytes and mtime map, and a clock;
- `memoryFolderFs`;
- `memoryFolderSource`: permission is always granted, and `same` compares
  identity.

The shared folder fixtures gain a "memory" adapter, so the scan, faithful
save, folder store, and watcher contract tests run on it too, including
`writeAtomic`'s `create` and `exclusive` rules.
- *Alternative: reuse the test fake OPFS through `browserFolderSource`.* It
  is test code with a fake scheduler and doesn't belong in the app bundle.

**4. The sample is seeded by the desk, not written as fixtures.**
`lib/content/letters-demo.ts` holds the texts of `AGENTS.md` and four letters
on one task, as plain strings. Bodies say `{date}` where the Handoff form's
header has its date.

The seeding can't live beside the texts: `lib/content` imports nothing. It
goes in a new `lib/demo/` layer, which may import `content`, `desk`,
`persist`, `platform`, and `page`. Its index also re-exports
`memoryPlatform` and the memory folder, so the demo route makes one dynamic
import. A new dependency-cruiser rule states the layer.

`seedLettersDemo(folder, visit)` in `lib/demo/seed.ts` does the rest:
1. It names the letters from the visit's UTC time, rounded down to the
   minute. The newest is 1 hour before it, and each earlier one is 1 day
   before the next.
2. It writes the files.
3. It seals with `sealLetter`, each `now` 30 minutes after the letter's
   name:
   - the oldest is returned with a reason;
   - the second is accepted;
   - the third is accepted, so its parent is the second's digest;
   - the fourth is left a draft.
4. It appends a line to the second letter, which breaks its seal the way an
   outside edit would.

Digests, parents, and states are then real, and the story reads right in
Postmark…: the accepted letter's parent is the one whose seal later broke.
The newest letter before the draft is the accepted one, so the existing
Compare behavior (the previous letter by name) puts the accepted letter
beside the draft.
- *Alternative: postmark JSON written as fixtures.* The digests would have to
  be recomputed whenever a word of a letter changes, and fixed dates would
  go stale.

**5. The demo's start, and Start over.**
After the demo workspace starts:
1. It creates a `MemoryFolder` and seeds it.
2. It calls `openFolder(handle)`.
3. It switches to Compare and opens the draft with the Workbench's
   `openLetter`.

The visit time is captured once per page load. **Start over** disposes the
demo workspace and builds a new one from the same time. That's simpler and
more complete than undoing each change: it discards seals, edits, new files,
library pages, and settings together. Only the signer's name carries over,
which the visit remembers until a reload or leaving.

In demo mode, the folder section:
- hides Open folder… and Close;
- shows Start over;
- has no "storage is blocked" footer, since the banner says nothing is
  saved.

**6. Postmark… and Next session… are general letter features.**
Both are useful in a real repository, and making them general keeps the
demo free of special views.
- `latestText` moves from `cli/letters.ts` into `lib/desk`, unchanged. The
  CLI imports it, so its output stays byte-for-byte the same.
- The workspace gains two read-only commands, so components never touch
  the `FolderFs`:
  - `nextSession()` returns `latestText(await readLetters(fs))` for the open
    folder;
  - `postmarkOf(path)` returns the letter's postmark and the digest of its
    current bytes. A `Letter` record carries no current digest, and a broken
    seal needs it.
- **Postmark…** is a button on the sealed chip, and opens a small dialog.
  It shows the parent's file name by matching the parent digest against the
  folder's accepted letters.
- **Next session…** sits in the Letters group's head beside New letter. It
  shows the text in a read-only, monospace dialog, read again when it opens
  and after each seal.

**7. The banner tracks steps from what the visitor did.**
The banner sits in the stage's `notice` slot, where the share view's banner
goes. A step is done when:
1. (read) the visitor opens Seal… on the draft, or seals it;
2. (seal) the draft has a postmark;
3. (postmark) Postmark… was opened;
4. (next session) Next session… was opened.

The banner offers shortcuts to the next step (Postmark…, Next session…)
once they apply, and offers Start over and Leave the demo. Its copy, and
the entry links', go in a new `components/demo-copy.ts` with a test, like
the other copy modules. The banner names no outside system.

**8. Keep `/` lean.**
The sample texts, the seeding, `memoryPlatform`, and `fs-memory` load only
through the demo route's dynamic import of `lib/demo`. None of them is
exported from the `platform`, `persist`, or `content` indexes.
`check-bundle.ts` lists them under `LAZY_MODULES`, so a stray static import
from `/` fails the build check.

**9. The route and its smoke test.**
- `app/demo/letters/page.tsx` renders `<Workbench mode="letters-demo" />`,
  titled "Letters demo · A4".
- The deploy's smoke test requests `/demo/letters` along with `/` and
  `/why`, and expects 200.
- The hosting spec's Routes requirement also gains `/element`, which is
  served already.

## Risks / Trade-offs

- **[A future storage port bypasses `Platform`, and the demo writes real
  storage]** → A test builds the demo workspace on `memoryPlatform()` with
  `localStorage`, `indexedDB`, `navigator.storage`, and `BroadcastChannel`
  stubbed to throw. It seals, starts over, and disposes, and expects no
  call.
- **[Settings written by the demo leak into `/` through the module-level
  store]** → Full page loads at both edges (Decision 2). The test above also
  checks that the demo's settings never reach a real `KeyValue`.
- **[A sample letter grows past 60 rows after a copy edit]** → A test seeds
  the sample on a fixed clock and checks the following:
  - each letter is at most 60 rows;
  - the states are Returned, Broken seal, Accepted, Draft;
  - the digests and parent are right;
  - the draft's previous letter is the accepted one;
  - delivery is the accepted letter before the seal, and the draft after.
- **[No WebGPU, so no fold]** → Flat writes the seal without a fold, as for
  any letter. The banner's copy doesn't promise the fold.
- **[Visitors mistake the demo for their own workbench]** → The banner is
  always shown, the page title says "Letters demo", and Leave the demo goes
  to their own pages.
- **[The route grows the shared workbench chunk]** → Decision 8 and
  `pnpm check:bundle`.

## Migration Plan

None. Nothing is stored, and no schema changes. Deploy as usual. Rolling back
is reverting the commit, and the demo leaves no data to clean up.

## Open Questions

- The sample letters' exact wording, the task they describe, and the
  sample signers' names. This is copy settled during implementation, under
  the 60-row and state constraints the tests enforce.
