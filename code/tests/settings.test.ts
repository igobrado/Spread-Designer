import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addRecent, readSettings, RECENT_LIMIT, writeSettings } from '../src/main/settings';
import { tempDir } from './helpers';

describe('settings', () => {
  it('moves a reopened project to the top of the recent list and caps it', () => {
    let recent: string[] = [];
    for (let i = 0; i < RECENT_LIMIT + 3; i++) recent = addRecent(recent, `/p/${i}.sdalbum`);
    recent = addRecent(recent, '/p/5.sdalbum');
    expect(recent).toHaveLength(RECENT_LIMIT);
    expect(recent[0]).toBe('/p/5.sdalbum');
    expect(recent.filter((p) => p === '/p/5.sdalbum')).toHaveLength(1);
  });

  it('round-trips and falls back to defaults for missing or broken files', async () => {
    const file = join(tempDir(), 'settings.json');
    expect(await readSettings(file)).toEqual({ theme: 'system', recent: [] });
    await writeSettings(file, { theme: 'dark', recent: ['/a.sdalbum'] });
    expect(await readSettings(file)).toEqual({ theme: 'dark', recent: ['/a.sdalbum'] });
    writeFileSync(file, '{ broken');
    expect(await readSettings(file)).toEqual({ theme: 'system', recent: [] });
  });
});
