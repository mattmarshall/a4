/**
 * The Letters demo's core (README, "Letters demo"): the sample repository
 * seeded into a memory folder, and the memory platform and folder the demo's
 * workspace runs on, so nothing reaches the visitor's storage, folders, or
 * other tabs. The demo route imports this dynamically, so the workbench's
 * first load doesn't carry it (scripts/check-bundle.ts checks).
 */

export { DEMO_FOLDER_NAME } from "../content/letters-demo.ts";
export { MemoryFolder, memoryFolderSource } from "../persist/folder/fs-memory.ts";
export { MemoryHandleStore } from "../platform/handle-store.ts";
export { memoryPlatform } from "../platform/memory.ts";
export { type DemoLetters, seedLettersDemo } from "./seed.ts";
