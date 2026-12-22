import { renameSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ImportedPhoto } from '@shared/importProtocol';
import type { Photo, Project } from '@shared/model';
import { missingExportMessage, relinkPhotos, replacePhotoFile } from '@shared/photos';
import { findEditedVersions, findRelinks, missingPaths } from '../src/main/relink';
import { makePhoto, makePhotoFolder } from './fixtures/images';
import { tempDir } from './helpers';

const ref = (path: string, id = path): { id: string; path: string; size: number } => ({
  id,
  path,
  size: statSync(path).size,
});

describe('finding moved photos (P7)', () => {
  it('relinks a moved folder of 100 photos with one choice', async () => {
    const root = tempDir();
    const paths = await makePhotoFolder(join(root, 'old', 'Wedding'), 100);
    const refs = paths.map((p) => ref(p));
    renameSync(join(root, 'old'), join(root, 'new'));

    expect(await missingPaths(paths)).toHaveLength(100);
    const found = await findRelinks(refs, join(root, 'new', 'Wedding'));
    expect(Object.keys(found)).toHaveLength(100);
    expect(found[paths[7]!]).toBe(join(root, 'new', 'Wedding', '0007.jpg'));
    expect(await missingPaths(Object.values(found))).toEqual([]);
  });

  it('one match pulls in photos from sibling folders outside the chosen one', async () => {
    const root = tempDir();
    const a = await makePhoto(join(root, 'old', 'Ceremony', 'a.jpg'));
    const b = await makePhoto(join(root, 'old', 'Party', 'b.jpg'), { width: 200 });
    const refs = [ref(a), ref(b)];
    renameSync(join(root, 'old'), join(root, 'moved'));

    const found = await findRelinks(refs, join(root, 'moved', 'Ceremony'));
    expect(found[a]).toBe(join(root, 'moved', 'Ceremony', 'a.jpg'));
    expect(found[b]).toBe(join(root, 'moved', 'Party', 'b.jpg'));
  });

  it('does not link a file with the same name but another size', async () => {
    const root = tempDir();
    const a = await makePhoto(join(root, 'old', 'a.jpg'));
    const refs = [ref(a)];
    await makePhoto(join(root, 'other', 'a.jpg'), { width: 400, height: 300 });
    expect(await findRelinks(refs, join(root, 'other'))).toEqual({});
  });
});

describe('finding edited versions (P7)', () => {
  it('takes the newest file named like the original plus a suffix', async () => {
    const dir = tempDir();
    const original = await makePhoto(join(dir, 'IMG_1234.jpg'));
    await makePhoto(join(dir, 'IMG_12345.jpg')); // another photo, not an edit
    const older = await makePhoto(join(dir, 'IMG_1234-Edit.jpg'));
    const newer = await makePhoto(join(dir, 'IMG_1234-Edit-2.tif'), { format: 'tiff' });
    utimesSync(older, new Date(2026, 0, 1), new Date(2026, 0, 1));
    utimesSync(newer, new Date(2026, 0, 2), new Date(2026, 0, 2));
    const lonely = await makePhoto(join(dir, 'IMG_9.jpg'));

    const found = await findEditedVersions([
      { id: 'a', path: original },
      { id: 'b', path: lonely },
      { id: 'c', path: join(dir, 'gone', 'x.jpg') },
    ]);
    expect(found).toEqual({ a: newer });
  });
});

function photo(id: string, extra: Partial<Photo> = {}): Photo {
  return {
    id,
    path: `/shoot/${id}.jpg`,
    size: 10,
    mtime: 1,
    quickHash: 'a'.repeat(40),
    widthPx: 300,
    heightPx: 200,
    faces: [],
    ...extra,
  };
}

const frame = {
  id: 'f1',
  photoId: 'p1',
  rect: { x: 5, y: 6, w: 100, h: 80 },
  crop: { zoom: 1.4, cx: 0.3, cy: 0.6, rotation: 2 },
};
const project = {
  photos: [
    photo('p1', {
      rating: 4,
      hero: true,
      takenAt: '2026-06-20T14:00:00',
      camera: 'Canon R5',
      faces: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }],
    }),
    photo('p2'),
  ],
  spreads: [{ id: 's1', mode: 'free', frames: [frame], texts: [] }],
} as unknown as Project;

describe('relinking and replacing in the model (P7)', () => {
  it('updates paths only for moved photos', () => {
    const next = relinkPhotos(project, { p2: '/new/p2.jpg' });
    expect(next.photos[1]!.path).toBe('/new/p2.jpg');
    expect(next.photos[0]).toBe(project.photos[0]);
    expect(relinkPhotos(project, {})).toBe(project);
  });

  it('replacing with the edited version keeps id, marks, faces and the frame crop', () => {
    const edited: ImportedPhoto = {
      path: '/shoot/p1-Edit.jpg',
      size: 20,
      mtime: 2,
      quickHash: 'b'.repeat(40),
      widthPx: 280,
      heightPx: 200,
      faces: [],
    };
    const next = replacePhotoFile(project, 'p1', edited);
    const p1 = next.photos[0]!;
    expect(p1).toMatchObject({
      id: 'p1',
      path: edited.path,
      quickHash: edited.quickHash,
      widthPx: 280,
      rating: 4,
      hero: true,
    });
    expect(p1.takenAt).toBe('2026-06-20T14:00:00');
    expect(p1.camera).toBe('Canon R5');
    expect(p1.faces).toHaveLength(1);
    expect(next.spreads).toBe(project.spreads);
    expect(next.spreads[0]!.frames[0]).toEqual(frame);
  });

  it('blocks export with a clear message only for missing photos used in the album', () => {
    expect(missingExportMessage(project, new Set(['p2']))).toBeUndefined();
    expect(missingExportMessage(project, new Set(['p1', 'p2']))).toBe(
      'Photos in the album are missing. Relink them before exporting: p1.jpg',
    );
  });
});
