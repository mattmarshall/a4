/**
 * The Letters demo's workspace (README, "Letters demo"): one per page, apart
 * from the workbench's (browser-workspace.ts), on a platform held in memory,
 * with the sample repository seeded into a memory folder and opened. Its
 * settings, drafts, and folder never reach the browser's storage, and it
 * talks to no other tab. `lib/demo` loads on first use, so the workbench's
 * first load doesn't carry it.
 *
 * The visit's time is taken once per page load: the sample is dated from it,
 * and Start over seeds the same sample again. Start over keeps only the
 * signer's name, which the visit remembers until a reload or leaving, and
 * whether the introduction was seen, so Start over doesn't show it again.
 */

// Relative imports, so Node's test runner can load this module (demo-workspace.test.ts).
import { WELCOME } from "../../lib/content/index.ts";
import type { DemoLetters, MemoryFolder } from "../../lib/demo/index.ts";
import { readSetting, resetSettingsStorage, SETTINGS, writeSetting } from "../../lib/persist/index.ts";
import { Workspace } from "../../lib/workspace/index.ts";

type DemoWorkspace = Workspace<MemoryFolder>;

export interface DemoSession {
  /** Changes on Start over, so the workbench mounts afresh. */
  readonly id: number;
  readonly workspace: DemoWorkspace;
  /** The sample's letters, by role. */
  readonly letters: DemoLetters;
}

let session: DemoSession | null = null;
let building: Promise<void> | null = null;
let holders = 0;
let visit: number | null = null;
let sessions = 0;
/** The walkthrough's introduction closed in this page load (letters-demo spec, "Start over"). */
let introWasSeen = false;
const listeners = new Set<() => void>();

function publish(): void {
  for (const listener of listeners) listener();
}

async function createSession(signer: string | null): Promise<DemoSession> {
  const demo = await import("../../lib/demo/index.ts");
  const platform = demo.memoryPlatform();
  visit ??= platform.clock.now();
  const folder = new demo.MemoryFolder(demo.DEMO_FOLDER_NAME);
  const letters = await demo.seedLettersDemo(folder, visit);
  // The constructor points settings at the platform's memory, before anything reads one.
  const workspace: DemoWorkspace = new Workspace({
    platform,
    folders: { source: demo.memoryFolderSource, handles: new demo.MemoryHandleStore<MemoryFolder>() },
    welcomeText: WELCOME,
    skipMigration: [],
    isVisible: () => typeof document === "undefined" || document.visibilityState === "visible",
  });
  if (signer) writeSetting(SETTINGS.signer, signer);
  const started = await workspace.start();
  if (started.ok) await workspace.openFolder(folder);
  return { id: ++sessions, workspace, letters };
}

/** Build a session unless one is building, and show it once the page still wants it. */
function build(signer: string | null): Promise<void> {
  building ??= createSession(signer)
    .then((next) => {
      if (holders === 0) {
        void next.workspace.dispose();
        return;
      }
      session = next;
      publish();
    })
    .finally(() => {
      building = null;
    });
  return building;
}

/** The demo's session, or null while it's being built. */
export const currentDemo = (): DemoSession | null => session;

export function subscribeDemo(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Hold the demo open; the first holder builds it. */
export function holdDemo(): void {
  holders++;
  if (!session) void build(null);
}

/**
 * Let go of the demo; when the last holder lets go (after a tick, so React's
 * StrictMode remount keeps it), it's disposed and settings go back to the
 * browser's storage for whatever page comes next.
 */
export function releaseDemo(): void {
  holders--;
  setTimeout(() => {
    if (holders > 0) return;
    const closing = session;
    session = null;
    resetSettingsStorage();
    void closing?.workspace.dispose();
  }, 0);
}

/** True once the introduction has closed in this page load; a reload shows it again. */
export const introSeen = (): boolean => introWasSeen;

/** The introduction closed: Start over won't show it again. */
export function markIntroSeen(): void {
  introWasSeen = true;
}

/** A fresh demo from the same visit time: seals, edits, new files, pages, and settings are discarded, but not the signer. */
export async function startOverDemo(): Promise<void> {
  const signer = readSetting(SETTINGS.signer);
  const closing = session;
  session = null;
  publish();
  await closing?.workspace.dispose();
  await build(signer);
}
