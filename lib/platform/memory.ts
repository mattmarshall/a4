/**
 * A platform held entirely in memory, for the Letters demo: settings, drafts,
 * remembered folders, and tabs live in Maps, and the library opens its
 * in-memory store. It touches no browser storage or messaging API at all
 * (local storage, IndexedDB, the origin private file system,
 * BroadcastChannel), so the demo can't write the visitor's storage or reach
 * their other tabs by accident. Everything is gone when the page unloads.
 */

import { systemClock } from "./clock.ts";
import type { DeviceStorage } from "./device-storage.ts";
import { MemoryHandleStore } from "./handle-store.ts";
import { MemoryKeyValue } from "./key-value.ts";
import { inProcessLocks } from "./locks.ts";
import type { Platform } from "./platform.ts";
import { randomId } from "./random-id.ts";
import type { TabRegistry } from "./tabs.ts";

/** No origin private file system and no local storage: the library opens its in-memory store. */
const NO_DEVICE_STORAGE: DeviceStorage = {
  opfsRoot: () => null,
  localStorage: () => null,
  persisted: async () => null,
  persist: async () => null,
};

/** Only this page's tab: nothing is shared with other tabs. */
function thisTabOnly(): TabRegistry {
  const held = new Set<string>();
  return {
    hold: (tabId) => {
      held.add(tabId);
    },
    live: async () => new Set(held),
  };
}

export function memoryPlatform(): Platform {
  return {
    clock: systemClock,
    locks: inProcessLocks(),
    keyValue: new MemoryKeyValue(),
    randomId,
    handles: new MemoryHandleStore(),
    tabs: thisTabOnly(),
    storage: NO_DEVICE_STORAGE,
    channel: () => null,
    // The demo's folder comes from memory, not a picker; this lets the workspace open it.
    folderPicker: true,
  };
}
