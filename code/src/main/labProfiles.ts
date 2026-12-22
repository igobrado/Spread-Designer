import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateLabProfile, type LabProfile } from '@shared/lab';

export interface ProfileLoadError {
  file: string;
  errors: string[];
}

export interface LoadedProfiles {
  profiles: LabProfile[];
  errors: ProfileLoadError[];
}

async function listJson(dir: string): Promise<string[]> {
  try {
    const names = await readdir(dir);
    return names.filter((n) => n.toLowerCase().endsWith('.json')).map((n) => join(dir, n));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

/**
 * Loads built-in profiles first, then the user's own (L3). A user profile with the same id as a
 * built-in one replaces it. Invalid files are reported, never thrown, so one bad file can't stop the app.
 */
export async function loadLabProfiles(dirs: { builtin: string; user: string }): Promise<LoadedProfiles> {
  const byId = new Map<string, LabProfile>();
  const errors: ProfileLoadError[] = [];

  for (const dir of [dirs.builtin, dirs.user]) {
    for (const file of await listJson(dir)) {
      let raw: unknown;
      try {
        raw = JSON.parse(await readFile(file, 'utf-8'));
      } catch (error) {
        errors.push({ file, errors: [`invalid JSON: ${(error as Error).message}`] });
        continue;
      }
      const result = validateLabProfile(raw);
      if (result.ok) byId.set(result.value.id, result.value);
      else errors.push({ file, errors: result.errors });
    }
  }
  return { profiles: [...byId.values()], errors };
}
