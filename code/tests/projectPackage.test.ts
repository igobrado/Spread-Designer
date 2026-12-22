import { createHash } from 'node:crypto';
import { readFileSync, statSync, utimesSync } from 'node:fs';
import { join, posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Photo, Project } from '@shared/model';
import { createProject } from '@shared/project';
import { isPackageEntry, packageContents, resolvePhotoPaths } from '@shared/projectPackage';
import { readProject } from '../src/main/projectFile';
import { readPackage, writePackage } from '../src/main/projectPackage';
import { processImage } from '../src/workers/imageProcessing';
import { makePhoto } from './fixtures/images';
import { fraveroProfile, tempDir } from './helpers';

const profile = fraveroProfile();

const photo = (id: string, path: string): Photo => ({
  id,
  path,
  size: 1,
  mtime: 0,
  quickHash: id.padEnd(40, '0'),
  widthPx: 10,
  heightPx: 10,
  faces: [],
});

const album = (photos: Photo[]): Project => ({
  ...createProject({ name: 'Ana & Marko', profile, productId: 'soft-book', formatId: '30x20' }, 'id'),
  photos,
});

const sha = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

describe('package contents', () => {
  it('stores Windows photos under photos/ with / and gives same names a number', () => {
    const { project, files } = packageContents(
      album([
        photo('a', 'C:\\Photos\\Ceremony\\IMG_0001.jpg'),
        photo('b', 'C:\\Photos\\Party\\img_0001.JPG'),
        photo('c', '/Users/me/Photos/IMG_0002.jpg'),
      ]),
    );
    expect(files.map((f) => f.entry)).toEqual([
      'photos/IMG_0001.jpg',
      'photos/img_0001 (2).JPG',
      'photos/IMG_0002.jpg',
    ]);
    expect(project.photos.map((p) => p.path)).toEqual(files.map((f) => f.entry));
  });

  it('accepts only the project and files directly in photos/', () => {
    expect(isPackageEntry('project.sdalbum')).toBe(true);
    expect(isPackageEntry('photos/IMG_0001 (2).jpg')).toBe(true);
    for (const bad of [
      '../evil.jpg',
      'photos/../evil.jpg',
      '/etc/passwd',
      'photos/a\\..\\b.jpg',
      'C:/x.jpg',
      'photos/sub/x.jpg',
      'photos/',
      'other/x.jpg',
    ]) {
      expect(isPackageEntry(bad), bad).toBe(false);
    }
  });

  it('resolves relative paths against the project folder and keeps absolute ones', () => {
    const p = resolvePhotoPaths(
      album([photo('a', 'photos/a.jpg'), photo('b', 'C:\\x\\b.jpg')]),
      '/m/Album',
      posix.join,
    );
    expect(p.photos.map((x) => x.path)).toEqual(['/m/Album/photos/a.jpg', 'C:\\x\\b.jpg']);
  });
});

describe('package round trip', () => {
  it('unpacks byte-identical originals with their identity, and the project opens with them', async () => {
    const src = tempDir();
    const paths = [
      await makePhoto(join(src, 'a', 'IMG_0001.jpg'), { color: '#c94', width: 300, height: 200 }),
      await makePhoto(join(src, 'b', 'IMG_0001.jpg'), { color: '#7ab', width: 200, height: 300 }),
    ];
    // An mtime with milliseconds: part of the quick hash, so it must survive the trip.
    utimesSync(paths[0]!, new Date(), new Date(1_750_000_000_123));
    const cache = tempDir();
    const photos = await Promise.all(
      paths.map(async (path, i) => ({ id: `p${i}`, ...(await processImage(path, cache)).photo })),
    );
    const project = album(photos);

    const zip = join(tempDir(), 'Ana & Marko.zip');
    const steps: number[] = [];
    await writePackage(project, zip, (done) => steps.push(done));
    expect(steps.at(-1)).toBe(photos.reduce((n, p) => n + p.size, 0));

    const folder = join(tempDir(), 'Ana & Marko');
    const file = await readPackage(zip, folder);
    expect(file).toBe(join(folder, 'Ana & Marko.sdalbum'));
    const stored = JSON.parse(readFileSync(file, 'utf-8')) as Project;
    expect(stored.photos.map((p) => p.path)).toEqual(['photos/IMG_0001.jpg', 'photos/IMG_0001 (2).jpg']);

    const opened = await readProject(file);
    opened.photos.forEach((p, i) => {
      expect(p.path).toBe(join(folder, 'photos', i === 0 ? 'IMG_0001.jpg' : 'IMG_0001 (2).jpg'));
      expect(sha(p.path)).toBe(sha(paths[i]!));
      // Milliseconds, as the quick hash uses them.
      expect(Math.round(statSync(p.path).mtimeMs)).toBe(Math.round(statSync(paths[i]!).mtimeMs));
    });
    const again = await Promise.all(opened.photos.map((p) => processImage(p.path, tempDir())));
    expect(again.map((r) => r.photo.quickHash)).toEqual(photos.map((p) => p.quickHash));
  });

  it('refuses to write a package with missing photos', async () => {
    const zip = join(tempDir(), 'x.zip');
    await expect(writePackage(album([photo('a', join(tempDir(), 'gone.jpg'))]), zip)).rejects.toThrow(
      'some photos are missing: gone.jpg',
    );
    expect(() => statSync(zip)).toThrow();
  });
});
