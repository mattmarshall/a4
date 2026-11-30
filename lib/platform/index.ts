/**
 * Platform ports: everything A4's core reads from the browser, behind small
 * interfaces. Only this folder touches `Date.now`, `crypto`, `indexedDB`,
 * `navigator`, `localStorage`, or `BroadcastChannel` (Biome enforces it, see
 * biome.json). Browser adapters are in `browser.ts`, and fakes for Node tests
 * are in `testing/`. The Letters demo's in-memory platform (`memory.ts`) is
 * reached through `lib/demo`, so the workbench's first load doesn't carry it.
 */

export { browserPlatform } from "./browser.ts";
export { browserChannel } from "./channel.ts";
export { IdbPluginStore, PLUGIN_CHANNEL } from "./plugin-store.ts";
export type { Platform } from "./platform.ts";
