import { existsSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  discardRecovery,
  HISTORY_INTERVAL_MS,
  HISTORY_KEEP,
  historyDir,
  loadProject,
  readProject,
  saveProject,
  snapshotIfDue,
} from '../src/main/projectFile';
import { createProject } from '@shared/project';
import { fraveroProfile, tempDir } from './helpers';

const project = createProject(
  { name: 'Ana & Marko', profile: fraveroProfile(), productId: 'soft-book', formatId: '30x20' },
  'p1',
);

describe('saveProject / readProject', () => {
  it('round-trips a project unchanged', async () => {
    const file = join(tempDir(), 'Ana.sdalbum');
    await saveProject(file, project);
    expect(await readProject(file)).toEqual(project);
    expect(existsSync(`${file}.tmp`)).toBe(false);
  });

  it('keeps the previous file intact when a write is interrupted', async () => {
    const file = join(tempDir(), 'Ana.sdalbum');
    await saveProject(file, project);
    const before = readFileSync(file, 'utf-8');

    const crashingWrite = async (path: string, data: string): Promise<void> => {
      await writeFile(path, data.slice(0, data.length / 2));
      throw new Error('disk full');
    };
    await expect(saveProject(file, { ...project, name: 'Changed' }, crashingWrite)).rejects.toThrow(
      'disk full',
    );

    expect(readFileSync(file, 'utf-8')).toBe(before);
    expect(await readProject(file)).toEqual(project);
  });
});

describe('loadProject recovery', () => {
  it('offers a newer, complete temp file left by a crash', async () => {
    const file = join(tempDir(), 'Ana.sdalbum');
    await saveProject(file, project);
    writeFileSync(`${file}.tmp`, JSON.stringify({ ...project, name: 'Newer' }));
    const old = new Date(Date.now() - 60_000);
    utimesSync(file, old, old);

    const result = await loadProject(file);
    expect(result.project.name).toBe('Ana & Marko');
    expect(result.recovered?.project.name).toBe('Newer');

    await discardRecovery(file);
    expect((await loadProject(file)).recovered).toBeUndefined();
  });

  it('ignores an incomplete temp file', async () => {
    const file = join(tempDir(), 'Ana.sdalbum');
    await saveProject(file, project);
    writeFileSync(`${file}.tmp`, '{ "schemaVersion": 1, "na');
    const old = new Date(Date.now() - 60_000);
    utimesSync(file, old, old);
    expect((await loadProject(file)).recovered).toBeUndefined();
  });

  it('rejects a project from a newer app version', async () => {
    const file = join(tempDir(), 'Ana.sdalbum');
    writeFileSync(file, JSON.stringify({ ...project, schemaVersion: 99 }));
    await expect(loadProject(file)).rejects.toThrow(/newer version/);
  });
});

describe('snapshotIfDue (P8 history)', () => {
  it('takes a snapshot at most every 10 minutes', async () => {
    const file = join(tempDir(), 'Ana.sdalbum');
    await saveProject(file, project);
    const now = new Date();
    expect(await snapshotIfDue(file, now)).toBe(true);
    expect(await snapshotIfDue(file, new Date(now.getTime() + 60_000))).toBe(false);

    const [snapshot] = readdirSync(historyDir(file));
    const old = new Date(now.getTime() - HISTORY_INTERVAL_MS - 1000);
    utimesSync(join(historyDir(file), snapshot!), old, old);
    expect(await snapshotIfDue(file, new Date(now.getTime() + 1000))).toBe(true);
    expect(readdirSync(historyDir(file))).toHaveLength(2);
  });

  it('keeps only the newest 20 snapshots', async () => {
    const file = join(tempDir(), 'Ana.sdalbum');
    await saveProject(file, project);
    const start = Date.UTC(2026, 0, 1);
    for (let i = 0; i < HISTORY_KEEP + 5; i++) {
      const now = new Date(start + i * HISTORY_INTERVAL_MS * 2);
      const existing = existsSync(historyDir(file)) ? readdirSync(historyDir(file)) : [];
      for (const name of existing) {
        const old = new Date(now.getTime() - HISTORY_INTERVAL_MS - 1000);
        utimesSync(join(historyDir(file), name), old, old);
      }
      await snapshotIfDue(file, now);
    }
    const names = readdirSync(historyDir(file)).sort();
    expect(names).toHaveLength(HISTORY_KEEP);
    expect(names[0]).toContain('20260101-');
  });
});
