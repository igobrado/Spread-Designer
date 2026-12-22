import { copyFileSync, existsSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cachePaths } from '../src/workers/cachePaths';
import { processImage, quickHash } from '../src/workers/imageProcessing';
import { makeCorrupt, makePhoto } from './fixtures/images';
import { tempDir } from './helpers';

describe('processImage (P2)', () => {
  it('reads EXIF capture time and camera and writes a thumbnail and a preview', async () => {
    const dir = tempDir();
    const file = await makePhoto(join(dir, 'a.jpg'), {
      width: 4000,
      height: 3000,
      takenAt: '2026:06:20 15:42:10',
      make: 'Canon',
      model: 'EOS R5',
    });
    const cache = join(dir, 'cache');
    const { photo, cached } = await processImage(file, cache);

    expect(cached).toBe(false);
    expect(photo).toMatchObject({
      path: file,
      widthPx: 4000,
      heightPx: 3000,
      takenAt: '2026-06-20T15:42:10',
      camera: 'Canon EOS R5',
      faces: [],
    });
    const paths = cachePaths(cache, photo.quickHash);
    const thumb = await sharp(paths.thumb).metadata();
    const preview = await sharp(paths.preview).metadata();
    expect(Math.max(thumb.width ?? 0, thumb.height ?? 0)).toBe(320);
    expect(Math.max(preview.width ?? 0, preview.height ?? 0)).toBe(2560);
  });

  it('applies EXIF orientation to the reported size and the cached images', async () => {
    const dir = tempDir();
    const file = await makePhoto(join(dir, 'portrait.jpg'), { width: 600, height: 400, orientation: 6 });
    const { photo } = await processImage(file, join(dir, 'cache'));
    expect([photo.widthPx, photo.heightPx]).toEqual([400, 600]);
    const thumb = await sharp(cachePaths(join(dir, 'cache'), photo.quickHash).thumb).metadata();
    expect((thumb.height ?? 0) > (thumb.width ?? 0)).toBe(true);
  });

  it('imports PNG and TIFF', async () => {
    const dir = tempDir();
    for (const format of ['png', 'tiff'] as const) {
      const file = await makePhoto(join(dir, `x.${format === 'png' ? 'png' : 'tif'}`), { format });
      const { photo } = await processImage(file, join(dir, 'cache'));
      expect(photo.widthPx).toBe(120);
      expect(photo).not.toHaveProperty('takenAt');
    }
  });

  it('reuses the cache when the same photo is imported again', async () => {
    const dir = tempDir();
    const file = await makePhoto(join(dir, 'a.jpg'));
    const cache = join(dir, 'cache');
    const first = await processImage(file, cache);
    const thumb = cachePaths(cache, first.photo.quickHash).thumb;
    const before = statSync(thumb).mtimeMs;
    const second = await processImage(file, cache);
    expect(second.cached).toBe(true);
    expect(statSync(thumb).mtimeMs).toBe(before);
  });

  it('rejects a corrupt file', async () => {
    const dir = tempDir();
    await expect(processImage(makeCorrupt(join(dir, 'bad.jpg')), join(dir, 'cache'))).rejects.toThrow();
    expect(existsSync(join(dir, 'cache'))).toBe(false);
  });
});

describe('quickHash', () => {
  it('stays the same when a file is copied with its modification time to another folder', async () => {
    const dir = tempDir();
    const file = await makePhoto(join(dir, 'a.jpg'));
    const moved = join(tempDir(), 'renamed.jpg');
    copyFileSync(file, moved);
    const { mtime } = statSync(file);
    utimesSync(moved, mtime, mtime);
    expect((await quickHash(moved)).hash).toBe((await quickHash(file)).hash);
  });

  it('changes when the content changes', async () => {
    const dir = tempDir();
    const a = await makePhoto(join(dir, 'a.jpg'), { color: '#123456' });
    const b = await makePhoto(join(dir, 'b.jpg'), { color: '#654321' });
    expect((await quickHash(a)).hash).not.toBe((await quickHash(b)).hash);
  });
});
