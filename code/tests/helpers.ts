import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { validateLabProfile, type LabProfile } from '@shared/lab';

export function tempDir(prefix = 'sd-test-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function fraveroProfile(): LabProfile {
  const raw: unknown = JSON.parse(
    readFileSync(resolve(__dirname, '../resources/presets/fravero-prophoto.json'), 'utf-8'),
  );
  const result = validateLabProfile(raw);
  if (!result.ok) throw new Error(result.errors.join('\n'));
  return result.value;
}
