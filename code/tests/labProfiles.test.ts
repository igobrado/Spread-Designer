import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadLabProfiles } from '../src/main/labProfiles';

const builtin = resolve(__dirname, '../resources/presets');
const fravero = readFileSync(join(builtin, 'fravero-prophoto.json'), 'utf-8');

function userDir(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'sd-profiles-'));
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}

describe('loadLabProfiles', () => {
  it('loads the built-in profile when the user folder does not exist', async () => {
    const result = await loadLabProfiles({ builtin, user: join(tmpdir(), 'sd-does-not-exist') });
    expect(result.errors).toEqual([]);
    expect(result.profiles.map((p) => p.id)).toEqual(['fravero-prophoto', 'instagram']);
  });

  it('adds valid user profiles and reports invalid ones without throwing', async () => {
    const own = { ...JSON.parse(fravero), id: 'my-lab', lab: 'My lab' };
    const dir = userDir({
      'my-lab.json': JSON.stringify(own),
      'broken.json': '{ not json',
      'invalid.json': JSON.stringify({ id: 'x' }),
      'notes.txt': 'ignored',
    });
    const result = await loadLabProfiles({ builtin, user: dir });
    expect(result.profiles.map((p) => p.id).sort()).toEqual(['fravero-prophoto', 'instagram', 'my-lab']);
    expect(result.errors.map((e) => e.file.split(/[\\/]/).pop()).sort()).toEqual([
      'broken.json',
      'invalid.json',
    ]);
    expect(result.errors.find((e) => e.file.endsWith('broken.json'))?.errors[0]).toMatch(/^invalid JSON/);
  });

  it('lets a user profile replace a built-in one with the same id', async () => {
    const replaced = { ...JSON.parse(fravero), lab: 'Fravero (edited)' };
    const result = await loadLabProfiles({ builtin, user: userDir({ 'f.json': JSON.stringify(replaced) }) });
    expect(result.profiles).toHaveLength(2);
    expect(result.profiles[0]?.lab).toBe('Fravero (edited)');
  });
});
