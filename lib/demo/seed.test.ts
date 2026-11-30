import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DEMO_RETURN_REASON, DEMO_SIGNER } from "../content/letters-demo.ts";
import {
  compareLetterNames,
  deskPage,
  latestText,
  LETTERS_DIR,
  LetterState,
  postmarkPath,
  readLetters,
  sealLetter,
} from "../desk/index.ts";
import { MemoryFolder, memoryFolderFs } from "../persist/folder/fs-memory.ts";
import { seedLettersDemo } from "./seed.ts";

/** 10:00 UTC on December 1, 2026. */
const VISIT = Date.UTC(2026, 11, 1, 10, 0, 37);

const sha256Urn = (bytes: Uint8Array) => `urn:a4:letter:sha256:${createHash("sha256").update(bytes).digest("hex")}`;

async function seeded() {
  const folder = new MemoryFolder("sample-service");
  const letters = await seedLettersDemo(folder, VISIT);
  const fs = memoryFolderFs(folder);
  const postmark = (path: string) => JSON.parse(folder.text(postmarkPath(path)) ?? "null");
  const bytes = (path: string) => folder.file(path)?.bytes ?? new Uint8Array();
  return { folder, letters, fs, postmark, bytes };
}

test("the letters are named from the visit: the newest an hour before it, each earlier one a day before the next", async () => {
  const { letters, postmark } = await seeded();
  assert.ok(letters.draft.startsWith(`${LETTERS_DIR}/2026-12-01-0900-`), letters.draft);
  assert.ok(letters.accepted.startsWith(`${LETTERS_DIR}/2026-11-30-0900-`), letters.accepted);
  assert.ok(letters.broken.startsWith(`${LETTERS_DIR}/2026-11-29-0900-`), letters.broken);
  assert.ok(letters.returned.startsWith(`${LETTERS_DIR}/2026-11-28-0900-`), letters.returned);
  assert.equal(postmark(letters.accepted).sealedAt, "2026-11-30T09:30:00Z", "sealed 30 minutes after its name");
});

test("the letters are, oldest first, Returned, Broken seal, Accepted, and Draft", async () => {
  const { fs, letters } = await seeded();
  const read = await readLetters(fs);
  assert.deepEqual(
    read.map((l) => [l.letter.path, l.letter.state]),
    [
      [letters.returned, LetterState.RETURNED],
      [letters.broken, LetterState.BROKEN],
      [letters.accepted, LetterState.ACCEPTED],
      [letters.draft, LetterState.DRAFT],
    ],
  );
  const returned = read[0]?.letter.postmark;
  assert.equal(returned?.reason, DEMO_RETURN_REASON);
  assert.equal(returned?.signer, DEMO_SIGNER);
});

test("every sample letter fits the A4 page", async () => {
  const { fs } = await seeded();
  const rows = deskPage("a4").rows;
  assert.equal(rows, 60);
  for (const { letter } of await readLetters(fs)) {
    assert.ok(letter.rowsUsed <= rows, `${letter.path} uses ${letter.rowsUsed} of ${rows} rows`);
  }
});

test("the seals are real: digests match the bytes sealed, and the broken one no longer does", async () => {
  const { letters, postmark, bytes } = await seeded();
  assert.equal(postmark(letters.accepted).digest, sha256Urn(bytes(letters.accepted)));
  assert.equal(postmark(letters.returned).digest, sha256Urn(bytes(letters.returned)));
  assert.notEqual(postmark(letters.broken).digest, sha256Urn(bytes(letters.broken)));
  assert.equal(
    postmark(letters.accepted).parent,
    postmark(letters.broken).digest,
    "accepted while its parent was intact",
  );
  assert.match(postmark(letters.accepted).digest, /^urn:a4:letter:sha256:[0-9a-f]{64}$/);
});

test("the letter before the draft is the accepted one, so Compare puts them side by side", async () => {
  const { folder, letters } = await seeded();
  const names = folder
    .paths()
    .filter((p) => p.startsWith(`${LETTERS_DIR}/`) && p.endsWith(".md"))
    .sort(compareLetterNames);
  assert.equal(names[names.indexOf(letters.draft) - 1], letters.accepted);
});

test("the next session receives the accepted letter, then the draft once it's accepted", async () => {
  const { fs, folder, letters } = await seeded();
  assert.equal(latestText(await readLetters(fs)), folder.text(letters.accepted));
  await sealLetter(fs, letters.draft, { verdict: "accepted", signer: "Sam", now: VISIT });
  assert.equal(latestText(await readLetters(fs)), folder.text(letters.draft));
});

test("returning the draft delivers the accepted letter, with a note naming the draft", async () => {
  const { fs, folder, letters } = await seeded();
  await sealLetter(fs, letters.draft, {
    verdict: "returned",
    reason: "Wait for the SDK release",
    signer: "Sam",
    now: VISIT,
  });
  const name = letters.draft.slice(LETTERS_DIR.length + 1);
  assert.equal(
    latestText(await readLetters(fs)),
    `${folder.text(letters.accepted)}\n---\nReturned: ${name}: Wait for the SDK release\n`,
  );
});

test("the same visit seeds the same sample", async () => {
  const a = await seeded();
  const b = await seeded();
  assert.deepEqual(a.letters, b.letters);
  for (const path of a.folder.paths()) assert.equal(a.folder.text(path), b.folder.text(path), path);
});
