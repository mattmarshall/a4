import { test } from "node:test";
import assert from "node:assert/strict";
import { currentDemo, holdDemo, releaseDemo, startOverDemo, subscribeDemo } from "./demo-workspace.ts";

async function until(check: () => boolean, ms = 5000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

test("the demo builds one workspace per page, starts over from the same visit, and lets go", async () => {
  let published = 0;
  const stop = subscribeDemo(() => published++);
  // React's StrictMode holds, lets go, and holds again at once: one workspace is built.
  holdDemo();
  releaseDemo();
  holdDemo();
  await until(() => currentDemo() !== null);
  const first = currentDemo();
  assert.ok(first);
  assert.equal(first.id, 1, "only one session was built");
  assert.equal(first.workspace.getSnapshot().folder.state.status, "connected", "the sample is open");
  assert.equal(first.workspace.getSnapshot().folder.letters.length, 4);

  await startOverDemo();
  const second = currentDemo();
  assert.ok(second);
  assert.equal(second.id, 2);
  assert.notEqual(second.workspace, first.workspace, "Start over is a new workspace");
  assert.deepEqual(second.letters, first.letters, "dated from the same visit, so the names are the same");

  releaseDemo();
  await until(() => currentDemo() === null);
  assert.ok(published >= 3, "holders heard each change");
  stop();
});
