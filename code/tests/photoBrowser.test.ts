import { describe, expect, it } from 'vitest';
import type { Photo, Project, Spread } from '@shared/model';
import {
  NO_FILTER,
  cameraGroups,
  filterPhotos,
  formatOffset,
  markForKey,
  markPhotos,
  parseOffset,
  photoUsage,
  rangeIds,
  sortPhotos,
  setCameraOffsets,
  withCameraOffset,
} from '@shared/photoBrowser';

function photo(id: string, extra: Partial<Photo> = {}): Photo {
  return {
    id,
    path: `/shoot/${id}.jpg`,
    size: 1,
    mtime: 0,
    quickHash: id.padEnd(40, '0'),
    widthPx: 300,
    heightPx: 200,
    faces: [],
    ...extra,
  };
}

function spread(...photoIds: (string | undefined)[]): Spread {
  return {
    id: crypto.randomUUID(),
    mode: 'free',
    texts: [],
    frames: photoIds.map((photoId, i) => ({
      id: `f${i}`,
      ...(photoId ? { photoId } : {}),
      rect: { x: 0, y: 0, w: 10, h: 10 },
      crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 },
    })),
  };
}

const ids = (photos: Photo[]): string[] => photos.map((p) => p.id);

describe('photo usage (P4)', () => {
  it('counts every frame that shows a photo, over all spreads', () => {
    const usage = photoUsage({ spreads: [spread('a', 'b', undefined), spread('a')] });
    expect(usage.get('a')).toBe(2);
    expect(usage.get('b')).toBe(1);
    expect(usage.has('c')).toBe(false);
  });
});

describe('sorting and camera clocks (P5)', () => {
  // Camera B's clock is 2 minutes behind camera A.
  const photos = [
    photo('a1', { camera: 'A', takenAt: '2026-06-20T14:00:00' }),
    photo('b1', { camera: 'B', takenAt: '2026-06-20T13:59:30' }),
    photo('a2', { camera: 'A', takenAt: '2026-06-20T14:01:00' }),
    photo('b2', { camera: 'B', takenAt: '2026-06-20T14:00:30' }),
    photo('a3', { camera: 'A', takenAt: '2026-06-20T14:02:00' }),
    photo('x', {}),
  ];

  it('sorts by capture time, photos without time last', () => {
    expect(ids(sortPhotos(photos, 'time'))).toEqual(['b1', 'a1', 'b2', 'a2', 'a3', 'x']);
  });

  it('a clock offset for one camera moves only that camera’s photos', () => {
    const before = sortPhotos(photos, 'time');
    const after = sortPhotos(photos, 'time', { B: 120 });
    expect(ids(after)).toEqual(['a1', 'a2', 'b1', 'a3', 'b2', 'x']);
    const of = (list: Photo[], cam: string): string[] => ids(list.filter((p) => p.camera === cam));
    expect(of(after, 'A')).toEqual(of(before, 'A'));
    expect(of(after, 'B')).toEqual(of(before, 'B'));
  });

  it('sorts by file name with numbers in natural order', () => {
    const named = [photo('n', { path: '/s/IMG_10.jpg' }), photo('m', { path: 'C:\\s\\IMG_9.jpg' })];
    expect(ids(sortPhotos(named, 'name'))).toEqual(['m', 'n']);
  });

  it('breaks equal times by file name', () => {
    const same = [
      photo('z', { path: '/s/b.jpg', takenAt: '2026-06-20T14:00:00' }),
      photo('y', { path: '/s/a.jpg', takenAt: '2026-06-20T14:00:00' }),
    ];
    expect(ids(sortPhotos(same, 'time'))).toEqual(['y', 'z']);
  });

  it('groups photos by camera', () => {
    expect(cameraGroups(photos)).toEqual([
      { camera: 'A', count: 3 },
      { camera: 'B', count: 2 },
      { camera: '', count: 1 },
    ]);
  });

  it('parses and formats offsets', () => {
    expect(parseOffset('+0:02:00')).toBe(120);
    expect(parseOffset('-1:30')).toBe(-5400);
    expect(parseOffset('0:00:05')).toBe(5);
    expect(parseOffset('1:75')).toBeUndefined();
    expect(parseOffset('abc')).toBeUndefined();
    expect(formatOffset(120)).toBe('+0:02:00');
    expect(formatOffset(-5405)).toBe('-1:30:05');
    expect(formatOffset(0)).toBe('0:00:00');
    expect(parseOffset(formatOffset(-3723))).toBe(-3723);
  });

  it('drops zero offsets', () => {
    expect(withCameraOffset({ A: 10 }, 'A', 0)).toEqual({});
    expect(withCameraOffset(undefined, 'B', -5)).toEqual({ B: -5 });
  });

  it('stores offsets in the project settings only when they change', () => {
    const project = { photos, settings: {} } as unknown as Project;
    const set = setCameraOffsets(project, { A: 0, B: 120 });
    expect(set.settings.cameraOffsetsSec).toEqual({ B: 120 });
    expect(setCameraOffsets(set, { A: 0, B: 120 })).toBe(set);
    expect('cameraOffsetsSec' in setCameraOffsets(set, { B: 0 }).settings).toBe(false);
  });
});

describe('filters (P6)', () => {
  const photos = [
    photo('p4', { rating: 4, heightPx: 400 }),
    photo('l5', { rating: 5, color: 'red' }),
    photo('l4used', { rating: 4 }),
    photo('l2', { rating: 2, color: 'red' }),
    photo('sq', { widthPx: 200, heightPx: 200 }),
  ];
  const usage = photoUsage({ spreads: [spread('l4used')] });

  it('combines rating and unused', () => {
    expect(ids(filterPhotos(photos, { ...NO_FILTER, minRating: 4, usage: 'unused' }, usage))).toEqual([
      'p4',
      'l5',
    ]);
  });

  it('shows only the photos the album uses', () => {
    expect(ids(filterPhotos(photos, { ...NO_FILTER, usage: 'used' }, usage))).toEqual(['l4used']);
  });

  it('filters by colour and orientation', () => {
    expect(ids(filterPhotos(photos, { ...NO_FILTER, color: 'red' }, usage))).toEqual(['l5', 'l2']);
    expect(ids(filterPhotos(photos, { ...NO_FILTER, orientation: 'portrait' }, usage))).toEqual(['p4']);
    expect(ids(filterPhotos(photos, { ...NO_FILTER, orientation: 'landscape' }, usage))).toEqual([
      'l5',
      'l4used',
      'l2',
    ]);
    expect(filterPhotos(photos, NO_FILTER, usage)).toHaveLength(5);
  });
});

describe('marks (P6, A3)', () => {
  const project = {
    photos: [photo('a', { rating: 3, color: 'blue' }), photo('b', { hero: true }), photo('c')],
  } as Project;

  it('sets and clears ratings', () => {
    const rated = markPhotos(project, new Set(['a', 'c']), { kind: 'rating', value: 5 });
    expect(rated.photos.map((p) => p.rating)).toEqual([5, undefined, 5]);
    const cleared = markPhotos(rated, new Set(['a']), { kind: 'rating', value: 0 });
    expect('rating' in cleared.photos[0]!).toBe(false);
  });

  it('toggles colour: set on all unless every photo already has it', () => {
    const mixed = markPhotos(project, new Set(['a', 'b']), { kind: 'color', value: 'blue' });
    expect(mixed.photos.map((p) => p.color)).toEqual(['blue', 'blue', undefined]);
    const off = markPhotos(mixed, new Set(['a', 'b']), { kind: 'color', value: 'blue' });
    expect(off.photos.map((p) => p.color)).toEqual([undefined, undefined, undefined]);
  });

  it('toggles the hero flag', () => {
    const on = markPhotos(project, new Set(['b', 'c']), { kind: 'hero' });
    expect(on.photos.map((p) => p.hero)).toEqual([undefined, true, true]);
    const off = markPhotos(on, new Set(['b', 'c']), { kind: 'hero' });
    expect(off.photos.map((p) => p.hero)).toEqual([undefined, undefined, undefined]);
  });

  it('returns the same project when nothing changes', () => {
    expect(markPhotos(project, new Set(['a']), { kind: 'rating', value: 3 })).toBe(project);
    expect(markPhotos(project, new Set(['nope']), { kind: 'hero' })).toBe(project);
  });

  it('maps keys 0–9 and H to marks', () => {
    expect(markForKey('0')).toEqual({ kind: 'rating', value: 0 });
    expect(markForKey('5')).toEqual({ kind: 'rating', value: 5 });
    expect(markForKey('6')).toEqual({ kind: 'color', value: 'red' });
    expect(markForKey('9')).toEqual({ kind: 'color', value: 'blue' });
    expect(markForKey('H')).toEqual({ kind: 'hero' });
    expect(markForKey('x')).toBeUndefined();
  });

  it('selects ranges in display order', () => {
    const order = [photo('a'), photo('b'), photo('c'), photo('d')];
    expect(rangeIds(order, 'c', 'a')).toEqual(['a', 'b', 'c']);
    expect(rangeIds(order, 'x', 'b')).toEqual(['b']);
  });
});
