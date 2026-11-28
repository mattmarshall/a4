import { test } from "node:test";
import assert from "node:assert/strict";
import { KeyValuePageStore } from "../persist/store/key-value.ts";
import { parsePageName } from "../persist/store/names.ts";
import type { ServedStore } from "../persist/store/remote.ts";
import { libraryIdOf } from "../persist/store/testing/library-id.ts";
import { isStoreError, type TrashId } from "../persist/store/types.ts";
import type { LibraryId } from "../persist/store/wire.ts";
import { MemoryKeyValue } from "../platform/key-value.ts";
import { ConfirmedStore } from "./confirmed-store.ts";

const n = parsePageName;
const NOTES = libraryIdOf("NotesNotesNotesNotes_1");
const OTHER = libraryIdOf("OtherOtherOtherOther_2");

/** A served library in memory: `id` is the library it says it serves, and `asked` counts GetLibrary. */
class Served extends KeyValuePageStore implements ServedStore {
  id: LibraryId = NOTES;
  asked = 0;
  constructor() {
    super(new MemoryKeyValue(), { kind: "served", durable: true });
  }
  async library(): Promise<LibraryId> {
    this.asked++;
    return this.id;
  }
}

async function trashed(served: Served, name: string): Promise<TrashId> {
  await served.create(n(name), name);
  await served.trash(n(name));
  const entry = (await served.listTrash()).find((t) => t.name === n(name));
  assert.ok(entry);
  return entry.id;
}

test("each change asks which library is served first; reads don't ask", async () => {
  const served = new Served();
  const store = new ConfirmedStore(served, NOTES, "127.0.0.1:4320");
  const restoreId = await trashed(served, "Old");
  const purgeId = await trashed(served, "Older");

  await store.create(n("Brief"), "v1");
  await store.createUnique("Brief", "v1");
  await store.write(n("Brief"), "v2");
  await store.rename(n("Brief"), n("Charter"));
  await store.trash(n("Charter"));
  await store.restore(restoreId);
  await store.purge(purgeId);
  assert.equal(served.asked, 7, "one GetLibrary per change");

  await store.list();
  await store.read(n("Old"));
  await store.listTrash();
  assert.equal(served.asked, 7, "reads go straight through");
});

test("a change to a library no longer served fails as unavailable, and changes nothing", async () => {
  const served = new Served();
  const store = new ConfirmedStore(served, NOTES, "127.0.0.1:4320");
  await served.create(n("Brief"), "v1");
  const trashId = await trashed(served, "Old");
  served.id = OTHER;
  const before = { pages: await served.list(), trash: await served.listTrash() };

  const changes: [string, () => Promise<unknown>][] = [
    ["create", () => store.create(n("New"), "x")],
    ["createUnique", () => store.createUnique("New", "x")],
    ["write", () => store.write(n("Brief"), "v2")],
    ["rename", () => store.rename(n("Brief"), n("Charter"))],
    ["trash", () => store.trash(n("Brief"))],
    ["restore", () => store.restore(trashId)],
    ["purge", () => store.purge(trashId)],
  ];
  for (const [name, change] of changes) {
    await assert.rejects(change, (error) => isStoreError(error, "unavailable"), name);
  }
  assert.deepEqual(await served.list(), before.pages);
  assert.deepEqual(await served.listTrash(), before.trash);
  assert.equal((await served.read(n("Brief"))).text, "v1");
});
