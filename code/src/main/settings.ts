import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ThemeSource } from '@shared/actions';

/** App-wide preferences (not project data). */
export interface AppSettings {
  theme: ThemeSource;
  /** Most recent first. */
  recent: string[];
}

export const RECENT_LIMIT = 10;

export const defaultSettings: AppSettings = { theme: 'system', recent: [] };

export function addRecent(recent: string[], path: string): string[] {
  return [path, ...recent.filter((p) => p !== path)].slice(0, RECENT_LIMIT);
}

export async function readSettings(file: string): Promise<AppSettings> {
  try {
    const raw = JSON.parse(await readFile(file, 'utf-8')) as Partial<AppSettings>;
    const theme = raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : 'system';
    const recent = Array.isArray(raw.recent) ? raw.recent.filter((p) => typeof p === 'string') : [];
    return { theme, recent: recent.slice(0, RECENT_LIMIT) };
  } catch {
    return { ...defaultSettings, recent: [] };
  }
}

/** Atomic write: a crash mid-write never leaves a half-written settings file. */
export async function writeSettings(file: string, settings: AppSettings): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify(settings, null, 2));
  await rename(tmp, file);
}
