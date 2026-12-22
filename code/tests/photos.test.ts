import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ImportedPhoto } from '@shared/importProtocol';
import { addImportedPhotos, applyFaces } from '@shared/photos';
import type { Project } from '@shared/model';
import { createProject } from '@shared/project';
import { expandImportPaths } from '../src/main/fsWalk';
import { fraveroProfile, tempDir } from './helpers';

const project = createProject({
  name: 'A',
  profile: fraveroProfile(),
  productId: 'soft-book',
  formatId: '30x20',
});
const photo = (path: string): ImportedPhoto => ({
  path,
  size: 1,
  mtime: 1,
  quickHash: 'h',
  widthPx: 3,
  heightPx: 2,
  faces: [],
});

describe('addImportedPhotos', () => {
  it('adds new photos with ids and skips paths already in the project', () => {
    let n = 0;
    const id = (): string => `id${++n}`;
    const once = addImportedPhotos(project, [photo('/a.jpg'), photo('/b.jpg'), photo('/a.jpg')], id);
    expect(once.photos.map((p) => [p.id, p.path])).toEqual([
      ['id1', '/a.jpg'],
      ['id2', '/b.jpg'],
    ]);
    const again = addImportedPhotos(once, [photo('/a.jpg')], id);
    expect(again).toBe(once);
  });
});

describe('expandImportPaths', () => {
  it('walks folders recursively, keeps supported files and skips hidden entries', async () => {
    const dir = tempDir();
    for (const f of [
      'b.JPG',
      'a.jpeg',
      'notes.txt',
      'sub/c.tif',
      'sub/d.png',
      '.hidden/e.jpg',
      'sub/.f.jpg',
    ]) {
      mkdirSync(join(dir, f, '..'), { recursive: true });
      writeFileSync(join(dir, f), '');
    }
    const files = await expandImportPaths([dir, join(dir, 'a.jpeg')]);
    expect(files.map((f) => f.slice(dir.length + 1))).toEqual(['a.jpeg', 'b.JPG', 'sub/c.tif', 'sub/d.png']);
  });
});

describe('applyFaces (A5)', () => {
  it('stores faces on photos with the same quick hash and skips unchanged ones', () => {
    const base = {
      id: 'a',
      path: '/a.jpg',
      size: 1,
      mtime: 1,
      quickHash: 'h1',
      widthPx: 2,
      heightPx: 1,
      faces: [],
    };
    const project = { photos: [base, { ...base, id: 'b', quickHash: 'h2' }] } as unknown as Project;
    const face = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
    const next = applyFaces(project, new Map([['h1', [face]]]));
    expect(next.photos[0]!.faces).toEqual([face]);
    expect(next.photos[1]).toBe(project.photos[1]);
    expect(applyFaces(next, new Map([['h1', [face]]]))).toBe(next);
  });
});
