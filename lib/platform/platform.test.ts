import { test } from "node:test";
import assert from "node:assert/strict";
import { settle } from "../persist/autosave/testing/fake-scheduler.ts";
import { MemoryHandleStore } from "./handle-store.ts";
import { MemoryKeyValue } from "./key-value.ts";
import { noLocks } from "./locks.ts";
import { randomId } from "./random-id.ts";
import { ChannelHub, fakePlatform, FakeTabs } from "./testing/fakes.ts";
import { MemoryFolder, memoryFolderSource } from "../persist/folder/fs-memory.ts";
import { readSetting, SETTINGS, writeSetting } from "../persist/settings.ts";
import { fileRef, parseFilePath } from "../persist/store/refs.ts";
import { Workspace } from "../workspace/workspace.ts";
import { memoryPlatform } from "./memory.ts";

test("random ids are 16 hex characters, and differ", () => {
  const a = randomId();
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.notEqual(a, randomId());
});

test("a channel reaches the other tabs, not its own", async () => {
  const hub = new ChannelHub();
  const a = hub.open("a4-pages");
  const b = hub.open("a4-pages");
  const other = hub.open("other");
  const got: string[] = [];
  a.subscribe(() => got.push("a"));
  b.subscribe((data) => got.push(`b:${(data as Uint8Array).join(",")}`));
  other.subscribe(() => got.push("other"));
  a.post(new Uint8Array([1, 2]));
  await settle();
  assert.deepEqual(got, ["b:1,2"]);
  b.close();
  a.post(new Uint8Array([3]));
  await settle();
  assert.deepEqual(got, ["b:1,2"], "a closed channel hears nothing");
});

test("fake tabs are live until they close", async () => {
  const tabs = new FakeTabs();
  tabs.hold("one");
  tabs.hold("two");
  tabs.close("one");
  assert.deepEqual([...(await tabs.live())], ["two"]);
});

test("a fake platform's clock follows its scheduler", async () => {
  const platform = fakePlatform();
  const start = platform.clock.now();
  await platform.scheduler.advance(1_500);
  assert.equal(platform.clock.now() - start, 1_500);
  assert.notEqual(platform.randomId(), platform.randomId());
});

test("memory adapters store what they're given", async () => {
  const kv = new MemoryKeyValue();
  kv.set("a4:x", "1");
  assert.deepEqual(kv.keys(), ["a4:x"]);
  const handles = new MemoryHandleStore();
  assert.equal(await handles.get("missing"), null);
  assert.equal(await noLocks.request("a", async () => 7), 7);
});

/** Globals the memory platform must never touch: browser storage, and messages to other tabs. */
const TRAPPED = ["localStorage", "sessionStorage", "indexedDB", "navigator", "BroadcastChannel"] as const;

test("a workspace on the memory platform touches no browser storage and no other tab", async () => {
  const touched: string[] = [];
  const saved = TRAPPED.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const name of TRAPPED) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get() {
        touched.push(name);
        throw new Error(`${name} was touched`);
      },
    });
  }
  try {
    const platform = memoryPlatform();
    const workspace = new Workspace({
      platform,
      folders: { source: memoryFolderSource, handles: new MemoryHandleStore<MemoryFolder>() },
      welcomeText: "Welcome to A4",
      skipMigration: [],
    });
    const started = await workspace.start();
    assert.ok(started.ok, "the workspace starts");
    assert.equal(workspace.getSnapshot().storage?.kind, "memory", "the library is held in memory");
    assert.ok((await workspace.createPage("Brief", "Purpose: test.\n")).ok);
    writeSetting(SETTINGS.mode, "compare");
    assert.equal(readSetting(SETTINGS.mode), "compare", "settings are kept, in memory");
    const folder = new MemoryFolder("sample-service");
    folder.put(".agents/letters/2026-12-01-0900-letter.md", "HANDOFF · test\n");
    assert.ok((await workspace.openFolder(folder)).ok, "a memory folder opens");
    const letter = parseFilePath(".agents/letters/2026-12-01-0900-letter.md");
    assert.ok(letter);
    assert.ok((await workspace.open("a", fileRef(letter))).ok);
    const sealed = await workspace.sealLetter("a", { verdict: "accepted", signer: "Dana" });
    assert.ok(sealed.ok, "a letter seals");
    assert.ok(folder.file(".agents/letters/2026-12-01-0900-letter.md.postmark.json"), "the postmark is in memory");
    assert.ok(platform.keyValue.keys().length > 0, "settings and drafts went to the platform's memory");
    await workspace.dispose();
  } finally {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete (globalThis as Record<string, unknown>)[name];
    }
  }
  assert.deepEqual(touched, [], "no browser storage or messaging API was touched");
});
