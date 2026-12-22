import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateLabProfile, type LabProfile } from '@shared/lab';
import { profileFileName, USER_PROFILE_PREFIX } from '@shared/labEdit';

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

/**
 * Saves a user's own profile (L3) into `dir` after the same validation as every other profile.
 * Built-in profiles are never written; nothing is written when validation fails.
 */
export async function saveUserProfile(
  dir: string,
  raw: unknown,
): Promise<{ ok: true; id: string } | { ok: false; errors: string[] }> {
  const result = validateLabProfile(raw);
  if (!result.ok) return result;
  const { id } = result.value;
  if (!id.startsWith(USER_PROFILE_PREFIX))
    return { ok: false, errors: [`id: must start with "${USER_PROFILE_PREFIX}"`] };
  await mkdir(dir, { recursive: true });
  const file = join(dir, profileFileName(id));
  const tmp = `${file}.tmp`;
  await writeFile(tmp, `${JSON.stringify(result.value, null, 2)}\n`, 'utf-8');
  await rename(tmp, file);
  return { ok: true, id };
}
