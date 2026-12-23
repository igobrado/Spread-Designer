import { describe, expect, it } from 'vitest';
import { drawnLook, greyOf } from '@shared/frameLook';
import type { Frame, Project } from '@shared/model';
import { createProject } from '@shared/project';
import { gridContext, setFrameLook, swapFrames } from '@shared/spreadEdit';
import { fraveroProfile } from './helpers';

const frame = (id: string, photoId: string, x: number): Frame => ({
  id,
  photoId,
  rect: { x, y: 20, w: 60, h: 40 },
  crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 },
});

function project(): Project {
  const p = createProject(
    { name: 'Look', profile: fraveroProfile(), productId: 'soft-book', formatId: '30x20' },
    'id',
  );
  const photo = (id: string): Project['photos'][number] => ({
    id,
    path: `/${id}.jpg`,
    size: 1,
    mtime: 0,
    quickHash: id.padEnd(40, '0'),
    widthPx: 600,
    heightPx: 400,
    faces: [],
  });
  return {
    ...p,
    photos: [photo('p1'), photo('p2')],
    spreads: [{ id: 's', mode: 'free', texts: [], frames: [frame('a', 'p1', 300), frame('b', 'p2', 400)] }],
  };
}
const first = (p: Project): Frame => p.spreads[0]!.frames[0]!;

describe('frame look', () => {
  it('changes only what is named, and takes fields off again', () => {
    let p = setFrameLook(project(), 's', 'a', { bw: true });
    p = setFrameLook(p, 's', 'a', { borderMm: 2, radiusMm: 5 });
    expect(first(p)).toMatchObject({ filter: 'bw', border: { widthMm: 2, color: '#000000' }, radiusMm: 5 });
    p = setFrameLook(p, 's', 'a', { bw: false, borderMm: 0, radiusMm: 0 });
    expect(first(p)).toEqual(first(project()));
  });

  it('returns the same project when nothing changes, so there is no empty undo step', () => {
    const p = setFrameLook(project(), 's', 'a', { borderMm: 2 });
    expect(setFrameLook(p, 's', 'a', { borderMm: 2 }).spreads[0]).toBe(p.spreads[0]);
  });

  it('remembers a chosen colour while the border is off', () => {
    let p = setFrameLook(project(), 's', 'a', { borderMm: 2, borderColor: '#ff0000' });
    p = setFrameLook(p, 's', 'a', { borderMm: 0 });
    expect(drawnLook(first(p)).borderMm).toBe(0);
    expect(first(setFrameLook(p, 's', 'a', { borderMm: 1 })).border).toEqual({
      widthMm: 1,
      color: '#ff0000',
    });
  });

  it('draws no more than the frame has room for and ignores a broken colour', () => {
    const look = drawnLook({
      rect: { x: 0, y: 0, w: 30, h: 10 },
      border: { widthMm: 9, color: '"/><script>' },
      radiusMm: 50,
    });
    expect(look).toEqual({ bw: false, borderMm: 5, borderColor: '#000000', radiusMm: 5 });
  });

  it('goes with the photo when two photos of a free spread are swapped', () => {
    const p = setFrameLook(project(), 's', 'a', { bw: true, radiusMm: 4 });
    const [a, b] = swapFrames(p, 's', 'a', 'b', gridContext(p, { w: 574, h: 216 }, 's')).spreads[0]!.frames;
    expect(a).toMatchObject({ id: 'a', photoId: 'p2' });
    expect(a!.filter).toBeUndefined();
    expect(b).toMatchObject({ id: 'b', photoId: 'p1', filter: 'bw', radiusMm: 4 });
  });

  it('weighs grey as CSS grayscale() does', () => {
    expect([greyOf(255, 0, 0), greyOf(0, 255, 0), greyOf(0, 0, 255)]).toEqual([54, 182, 18]);
  });
});
