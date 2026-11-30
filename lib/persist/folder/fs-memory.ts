/**
 * FolderFs and FolderSource held in memory, for the Letters demo. A
 * `MemoryFolder` is the "handle": a name and its files by relative POSIX
 * path, each with its bytes and modification time. Folders are implied by
 * the paths of the files in them. Nothing touches the device, and the folder
 * is gone with the page. The folder contract tests run on it as they do on
 * the browser and Node adapters (testing/fixtures.ts).
 */

import { type Clock, systemClock } from "../../platform/clock.ts";
import { FsError, type FileStat, type FolderEntry, type FolderFs, type FolderSource, type WriteOptions } from "./fs.ts";

interface MemoryFile {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly modifiedAt: number;
}

const encoder = new TextEncoder();

/** A folder's files, in memory. */
export class MemoryFolder {
  readonly name: string;
  readonly #files = new Map<string, MemoryFile>();
  readonly #writes = new Map<string, number>();
  readonly #clock: Clock;
  #removed = false;

  constructor(name: string, options: { clock?: Clock } = {}) {
    this.name = name;
    this.#clock = options.clock ?? systemClock;
  }

  /** The file at `path`, or undefined. */
  file(path: string): MemoryFile | undefined {
    return this.#files.get(path);
  }

  /** Every file's path. */
  paths(): string[] {
    return [...this.#files.keys()];
  }

  /** False once the folder was removed: it is then not found, as a deleted folder on disk is. */
  get exists(): boolean {
    return !this.#removed;
  }

  /** True when some file lies under `dir` ("" is the folder itself). */
  hasFolder(dir: string): boolean {
    if (this.#removed) return false;
    if (dir === "") return true;
    const prefix = `${dir}/`;
    for (const path of this.#files.keys()) if (path.startsWith(prefix)) return true;
    return false;
  }

  /**
   * Write a file as another program would, creating it if needed, modified
   * now or at `at` (epoch milliseconds). Each write gets a later modification
   * time than the file had, so a watcher always sees the change.
   */
  put(path: string, content: string | Uint8Array, at?: number): FileStat {
    const bytes = new Uint8Array(typeof content === "string" ? encoder.encode(content) : content);
    const before = this.#files.get(path)?.modifiedAt ?? Number.NEGATIVE_INFINITY;
    const modifiedAt = Math.max(Math.floor(at ?? this.#clock.now()), before + 1);
    this.#files.set(path, { bytes, modifiedAt });
    return { size: bytes.byteLength, modifiedAt };
  }

  /** A write through the FolderFs: counted, for tests that check A4 didn't write a file. */
  commit(path: string, bytes: Uint8Array): FileStat {
    this.#writes.set(path, (this.#writes.get(path) ?? 0) + 1);
    return this.put(path, bytes);
  }

  /** Writes through the FolderFs to `path`. */
  writes(path: string): number {
    return this.#writes.get(path) ?? 0;
  }

  /** A file's text, or null when it doesn't exist. */
  text(path: string): string | null {
    const file = this.#files.get(path);
    return file ? new TextDecoder().decode(file.bytes) : null;
  }

  /** Delete the folder and its files, as another program would. */
  remove(): void {
    this.#removed = true;
    this.#files.clear();
    this.#writes.clear();
  }
}

const notFound = (path: string) => new FsError("not-found", `“${path}” doesn’t exist.`);

class MemoryFolderFs implements FolderFs {
  readonly #folder: MemoryFolder;

  constructor(folder: MemoryFolder) {
    this.#folder = folder;
  }

  get name(): string {
    return this.#folder.name;
  }

  async *entries(dir: string): AsyncIterable<FolderEntry> {
    if (!this.#folder.hasFolder(dir)) throw notFound(dir || this.name);
    const prefix = dir === "" ? "" : `${dir}/`;
    const files: string[] = [];
    const folders = new Set<string>();
    for (const path of this.#folder.paths()) {
      if (!path.startsWith(prefix)) continue;
      const rest = path.slice(prefix.length);
      const slash = rest.indexOf("/");
      if (slash === -1) files.push(rest);
      else folders.add(rest.slice(0, slash));
    }
    for (const name of folders) yield { name, kind: "directory" };
    for (const name of files) yield { name, kind: "file" };
  }

  async stat(path: string): Promise<FileStat | null> {
    const file = this.#folder.file(path);
    return file ? { size: file.bytes.byteLength, modifiedAt: file.modifiedAt } : null;
  }

  async readBytes(path: string, options: { maxBytes?: number } = {}) {
    const file = this.#folder.file(path);
    if (!file) throw notFound(path);
    const stat = { size: file.bytes.byteLength, modifiedAt: file.modifiedAt };
    if (options.maxBytes !== undefined && stat.size > options.maxBytes) return { stat, bytes: null };
    return { stat, bytes: file.bytes.slice() };
  }

  async writeAtomic(path: string, bytes: Uint8Array<ArrayBuffer>, options: WriteOptions = {}): Promise<FileStat> {
    if (!this.#folder.exists) throw notFound(path);
    const exclusive = options.exclusive ?? false;
    const create = (options.create ?? false) || exclusive;
    const exists = this.#folder.file(path) !== undefined;
    if (!exists && !create) throw notFound(path);
    if (exists && exclusive) throw new FsError("exists", `“${path}” already exists.`);
    if (this.#folder.hasFolder(path)) throw new FsError("failed", `“${path}” is a folder.`);
    // A file can't hold a folder: writing under one fails as it does on disk.
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) {
      if (this.#folder.file(parts.slice(0, i).join("/"))) throw notFound(path);
    }
    return this.#folder.commit(path, bytes);
  }
}

/** A memory folder's files. */
export function memoryFolderFs(folder: MemoryFolder): FolderFs {
  return new MemoryFolderFs(folder);
}

/** Memory always grants access; two folders are the same only when they are one object. */
export const memoryFolderSource: FolderSource<MemoryFolder> = {
  name: (folder) => folder.name,
  same: async (a, b) => a === b,
  queryPermission: async () => "granted",
  requestPermission: async () => "granted",
  open: (folder) => memoryFolderFs(folder),
};
