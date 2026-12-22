/** Project files on disk (P8): atomic saves, crash recovery and a rolling history of snapshots. */
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { migrateProject } from '@shared/migrations';
import type { Project } from '@shared/model';
import { resolvePhotoPaths } from '@shared/projectPackage';

export const HISTORY_INTERVAL_MS = 10 * 60 * 1000;
export const HISTORY_KEEP = 20;

const tmpPath = (file: string): string => `${file}.tmp`;
export const historyDir = (file: string): string => `${file}-history`;

function serialize(project: Project): string {
  return `${JSON.stringify(project, null, 2)}\n`;
}

/**
 * Writes the project atomically: the new content goes to `<file>.tmp` and is renamed over the
 * original only when complete, so a crash mid-write leaves the previous file intact.
 */
export async function saveProject(
  file: string,
  project: Project,
  write: (path: string, data: string) => Promise<void> = (p, d) => writeFile(p, d, 'utf-8'),
): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const tmp = tmpPath(file);
  await write(tmp, serialize(project));
  await rename(tmp, file);
}

/** Reads a project; relative photo paths (from a package, P9) are resolved against its folder. */
export async function readProject(file: string): Promise<Project> {
  const raw: unknown = JSON.parse(await readFile(file, 'utf-8'));
  return resolvePhotoPaths(migrateProject(raw), dirname(file), join);
}

export interface LoadResult {
  project: Project;
  /** A newer, complete autosave left behind by a crash; the caller asks whether to use it. */
  recovered?: { project: Project; savedAt: Date };
}

export async function loadProject(file: string): Promise<LoadResult> {
  const project = await readProject(file);
  const tmp = tmpPath(file);
  try {
    const [tmpStat, fileStat] = await Promise.all([stat(tmp), stat(file)]);
    if (tmpStat.mtimeMs > fileStat.mtimeMs) {
      const recovered = await readProject(tmp);
      return { project, recovered: { project: recovered, savedAt: tmpStat.mtime } };
    }
  } catch {
    // No temp file, or it is incomplete: nothing to recover.
  }
  return { project };
}

/** Removes a leftover temp file after the user decided about recovery. */
export async function discardRecovery(file: string): Promise<void> {
  await rm(tmpPath(file), { force: true });
}

function stamp(date: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

/**
 * Copies the saved project into `<file>-history/` when the newest snapshot is older than
 * HISTORY_INTERVAL_MS, keeping the newest HISTORY_KEEP snapshots.
 */
export async function snapshotIfDue(file: string, now: Date = new Date()): Promise<boolean> {
  const dir = historyDir(file);
  await mkdir(dir, { recursive: true });
  const snapshots = (await readdir(dir)).filter((n) => n.endsWith('.sdalbum')).sort();
  const newest = snapshots.at(-1);
  if (newest) {
    const { mtimeMs } = await stat(join(dir, newest));
    if (now.getTime() - mtimeMs < HISTORY_INTERVAL_MS) return false;
  }
  const name = `${basename(file, '.sdalbum')} ${stamp(now)}.sdalbum`;
  await copyFile(file, join(dir, name));
  const all = [...snapshots, name].sort();
  for (const old of all.slice(0, Math.max(0, all.length - HISTORY_KEEP))) {
    await rm(join(dir, old), { force: true });
  }
  return true;
}
