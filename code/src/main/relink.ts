/**
 * Finding photo files again (P7): which are missing, where moved ones went, and edited versions
 * next to the originals. Only reads the disk.
 */
import { readdir, stat } from 'node:fs/promises';
import { basename, dirname, extname, join, sep } from 'node:path';
import { isImportable } from '@shared/importProtocol';
import type { PhotoFileRef } from '@shared/ipc';
import { fileName } from '@shared/photoBrowser';
import { expandImportPaths } from './fsWalk';

export type { PhotoFileRef };

/** Checks many files a few at a time, so a large album does not open thousands of handles. */
async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const run = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++;
      out[index] = await fn(items[index] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return out;
}

async function sizeOf(path: string): Promise<number | undefined> {
  try {
    const info = await stat(path);
    return info.isFile() ? info.size : undefined;
  } catch {
    return undefined;
  }
}

/** Paths from the list that are not readable files. */
export async function missingPaths(paths: readonly string[]): Promise<string[]> {
  const sizes = await mapLimited(paths, 32, sizeOf);
  return paths.filter((_, i) => sizes[i] === undefined);
}

const segments = (path: string): string[] => path.split(/[\\/]/);

/**
 * For a moved file, the folders that changed: `/old/Wedding/a.jpg` → `/new/Wedding/a.jpg` gives
 * `/old` → `/new`, so the rest of the old tree can be looked for under the new one.
 */
function prefixMapping(oldPath: string, newPath: string): { from: string[]; to: string[] } {
  const a = segments(oldPath);
  const b = segments(newPath);
  let k = 0;
  while (
    k < a.length &&
    k < b.length &&
    a[a.length - 1 - k]?.toLowerCase() === b[b.length - 1 - k]?.toLowerCase()
  )
    k++;
  return { from: a.slice(0, a.length - k), to: b.slice(0, b.length - k) };
}

function startsWith(path: string[], prefix: string[]): boolean {
  return prefix.length <= path.length && prefix.every((s, i) => s.toLowerCase() === path[i]?.toLowerCase());
}

/**
 * Looks for missing photos in `folder` (recursively) by file name and size. Every match also
 * tells where the rest of its old folder tree moved, so photos outside `folder` are found too.
 * Returns photo id → new path.
 */
export async function findRelinks(
  missing: readonly PhotoFileRef[],
  folder: string,
): Promise<Record<string, string>> {
  const byName = new Map<string, string[]>();
  for (const path of await expandImportPaths([folder])) {
    const key = basename(path).toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), path]);
  }

  const found: Record<string, string> = {};
  const mappings: { from: string[]; to: string[] }[] = [];
  const taken = new Set<string>();

  for (const photo of missing) {
    for (const candidate of byName.get(fileName(photo.path).toLowerCase()) ?? []) {
      if (taken.has(candidate) || (await sizeOf(candidate)) !== photo.size) continue;
      found[photo.id] = candidate;
      taken.add(candidate);
      const mapping = prefixMapping(photo.path, candidate);
      if (mapping.from.length > 0 && mapping.to.length > 0) mappings.push(mapping);
      break;
    }
  }

  for (const photo of missing) {
    if (found[photo.id]) continue;
    const parts = segments(photo.path);
    for (const { from, to } of mappings) {
      if (!startsWith(parts, from)) continue;
      const candidate = [...to, ...parts.slice(from.length)].join(sep);
      if (!taken.has(candidate) && (await sizeOf(candidate)) === photo.size) {
        found[photo.id] = candidate;
        taken.add(candidate);
        break;
      }
    }
  }
  return found;
}

/** Characters that may follow the original name in an edited copy: `-Edit`, `_edit`, ` copy`, `.1`. */
const EDIT_SEPARATOR = /^[-_ .(]/;

/**
 * For each photo, the newest file in the same folder whose name is the original name plus a
 * suffix (e.g. `IMG_1234.CR3` → `IMG_1234-Edit.jpg`). Returns photo id → edited path.
 */
export async function findEditedVersions(
  photos: readonly Pick<PhotoFileRef, 'id' | 'path'>[],
): Promise<Record<string, string>> {
  const listings = new Map<string, Promise<string[]>>();
  const list = (dir: string): Promise<string[]> => {
    let entries = listings.get(dir);
    if (!entries) {
      entries = readdir(dir).catch(() => []);
      listings.set(dir, entries);
    }
    return entries;
  };

  const found: Record<string, string> = {};
  for (const photo of photos) {
    const dir = dirname(photo.path);
    const name = basename(photo.path);
    const stem = name.slice(0, name.length - extname(name).length).toLowerCase();
    let best: { path: string; mtime: number } | undefined;
    for (const entry of await list(dir)) {
      if (entry === name || !isImportable(entry)) continue;
      const lower = entry.toLowerCase();
      if (!lower.startsWith(stem) || !EDIT_SEPARATOR.test(lower.slice(stem.length))) continue;
      const path = join(dir, entry);
      const info = await stat(path).catch(() => undefined);
      if (info?.isFile() && (!best || info.mtimeMs > best.mtime)) best = { path, mtime: info.mtimeMs };
    }
    if (best) found[photo.id] = best.path;
  }
  return found;
}
