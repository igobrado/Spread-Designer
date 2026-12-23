import { describe, expect, it } from 'vitest';
import {
  addSpread,
  applyTemplate,
  canSaveTemplate,
  deleteSpread,
  deleteTemplate,
  movePhoto,
  moveSpread,
  saveTemplate,
  templatesFor,
} from '@shared/albumEdit';
import { History } from '@shared/history';
import { layoutSpread, printedPages } from '@shared/layout';
import type { Photo, Project, RectMm, Spread } from '@shared/model';
import { createProject } from '@shared/project';
import { applyCandidate, gridContext, gridPhotos, setFrameLook } from '@shared/spreadEdit';
import { fraveroProfile } from './helpers';

const canvas = { w: 574, h: 216 };

const photo = (i: number, w: number, h: number): Photo => ({
  id: `p${i}`,
  path: `/s/${i}.jpg`,
  size: 1,
  mtime: 0,
  quickHash: 'a'.repeat(40),
  widthPx: w,
  heightPx: h,
  takenAt: `2026-06-20T12:00:${String(i).padStart(2, '0')}`,
  faces: [],
});

let n = 0;
const newId = (): string => `id${n++}`;

/** Spread s1 holds p0–p2 (landscape, portrait, landscape); s2 holds p3–p5 (all portrait). */
function setup(): Project {
  const base = createProject(
    { name: 'T', profile: fraveroProfile(), productId: 'soft-book', formatId: '30x20' },
    'id',
  );
  let p: Project = {
    ...base,
    photos: [
      photo(0, 6000, 4000),
      photo(1, 4000, 6000),
      photo(2, 6000, 4000),
      photo(3, 4000, 6000),
      photo(4, 4000, 6000),
      photo(5, 4000, 6000),
    ],
    spreads: [
      { id: 's1', mode: 'grid', frames: [], texts: [] },
      { id: 's2', mode: 'grid', frames: [], texts: [] },
      { id: 's3', mode: 'grid', frames: [], texts: [] },
    ],
  };
  for (const [spread, ids] of [
    ['s1', ['p0', 'p1', 'p2']],
    ['s2', ['p3', 'p4', 'p5']],
  ] as const) {
    const ctx = gridContext(p, canvas, spread);
    for (const id of ids) {
      const photos = gridPhotos(p, spread, id)!;
      p = applyCandidate(
        p,
        spread,
        layoutSpread(photos, ctx.zone, { gapMm: ctx.gapMm, gutterZoneMm: ctx.gutterZoneMm })[0]!,
        newId,
      );
    }
  }
  return p;
}

const ids = (p: Project): string[] => p.spreads.map((s) => s.id);

describe('album overview (E8)', () => {
  it('reorders, adds and deletes spreads', () => {
    const p = setup();
    expect(ids(moveSpread(p, 0, 2))).toEqual(['s2', 's3', 's1']);
    expect(ids(moveSpread(p, 2, 0))).toEqual(['s3', 's1', 's2']);
    expect(moveSpread(p, 1, 1)).toBe(p);
    expect(ids(addSpread(p, 1, 'new'))).toEqual(['s1', 'new', 's2', 's3']);
    expect(ids(addSpread(p, 99, 'end')).at(-1)).toBe('end');
    expect(ids(deleteSpread(p, 's2'))).toEqual(['s1', 's3']);
  });

  it('a reorder is one undo step that restores the exact order', () => {
    const h = new History<Project>();
    const p = setup();
    const moved = h.change(p, (d) => moveSpread(d, 0, 2));
    expect(ids(moved)).toEqual(['s2', 's3', 's1']);
    expect(h.undo(moved)).toEqual(p);
    expect(h.canUndo).toBe(false);
  });
});

/** Every frame has its photo's shape and lies inside the zone. */
function expectUncropped(p: Project, spread: Spread, zone: RectMm): void {
  for (const { photoId, rect } of spread.frames) {
    const ph = p.photos.find((x) => x.id === photoId)!;
    expect(rect.w / rect.h).toBeCloseTo(ph.widthPx / ph.heightPx, 6);
    expect(rect.x).toBeGreaterThanOrEqual(zone.x - 1e-6);
    expect(rect.y).toBeGreaterThanOrEqual(zone.y - 1e-6);
    expect(rect.x + rect.w).toBeLessThanOrEqual(zone.x + zone.w + 1e-6);
    expect(rect.y + rect.h).toBeLessThanOrEqual(zone.y + zone.h + 1e-6);
  }
}

describe('saved layouts (E10)', () => {
  it('a template applied to a spread with other photo shapes does not crop them', () => {
    let p = setup();
    const ctx = gridContext(p, canvas, 's2');
    expect(canSaveTemplate(p, 's1')).toBe(true);
    expect(canSaveTemplate(p, 's3')).toBe(false); // empty
    p = saveTemplate(p, 's1', 'Three', 't1');
    expect(p.savedLayouts).toHaveLength(1);
    expect(p.savedLayouts[0]!.photoCount).toBe(3);
    expect(templatesFor(p, p.spreads[1]!).map((t) => t.id)).toEqual(['t1']);
    expect(templatesFor(p, p.spreads[2]!)).toEqual([]);

    const applied = applyTemplate(p, 's2', 't1', ctx, newId);
    const s2 = applied.spreads[1]!;
    expect(s2.mode).toBe('grid');
    expect(s2.frames.map((f) => f.photoId).sort()).toEqual(['p3', 'p4', 'p5']);
    expectUncropped(applied, s2, ctx.zone);
    // Same arrangement as the source spread; sizes follow the photos.
    const shape = (node: Spread['tree']): unknown =>
      node?.kind === 'split' ? [node.dir, node.children.map(shape)] : 'cell';
    expect(shape(s2.tree)).toEqual(shape(p.spreads[0]!.tree));
  });

  it('ignores a template with another photo count, and deletes templates', () => {
    let p = saveTemplate(setup(), 's1', 'Three', 't1');
    expect(applyTemplate(p, 's3', 't1', gridContext(p, canvas, 's3'))).toBe(p);
    p = deleteTemplate(p, 't1');
    expect(p.savedLayouts).toEqual([]);
  });
});

describe('moving a photo to another spread', () => {
  /** Puts `photoId` on a grid spread the way the editor does. */
  const placeOn =
    (spreadId: string, photoId: string) =>
    (p: Project): Project => {
      const ctx = gridContext(p, canvas, spreadId);
      const best = layoutSpread(gridPhotos(p, spreadId, photoId)!, ctx.zone, ctx)[0]!;
      return applyCandidate(p, spreadId, best, newId);
    };
  const ids = (p: Project, i: number): string[] => p.spreads[i]!.frames.map((f) => f.photoId!).sort();

  it('takes the black and white, border and corners of a moved photo along', () => {
    const start = setup();
    const from = start.spreads[0]!.frames.find((f) => f.photoId === 'p1')!;
    const styled = setFrameLook(start, 's1', from.id, { bw: true, borderMm: 2, radiusMm: 5 });
    const moved = movePhoto(styled, 'p1', 's1', 's2', canvas, placeOn('s2', 'p1'));
    expect(moved.spreads[1]!.frames.find((f) => f.photoId === 'p1')).toMatchObject({
      filter: 'bw',
      border: { widthMm: 2 },
      radiusMm: 5,
    });
  });

  it('leaves one spread, joins the other and keeps its zoom', () => {
    const start = setup();
    const frame = start.spreads[0]!.frames.find((f) => f.photoId === 'p1')!;
    const zoomed = withCrop(start, frame.id, 2);
    const moved = movePhoto(zoomed, 'p1', 's1', 's2', canvas, placeOn('s2', 'p1'));
    expect(ids(moved, 0)).toEqual(['p0', 'p2']);
    expect(ids(moved, 1)).toEqual(['p1', 'p3', 'p4', 'p5']);
    expect(moved.spreads[1]!.frames.find((f) => f.photoId === 'p1')!.crop.zoom).toBe(2);
  });

  it('changes nothing when the frame is locked or the target refuses the photo', () => {
    const start = setup();
    expect(movePhoto(start, 'p1', 's1', 's2', canvas, (p) => p)).toBe(start);
    const locked: Project = {
      ...start,
      spreads: start.spreads.map((s) => ({ ...s, frames: s.frames.map((f) => ({ ...f, locked: true })) })),
    };
    expect(movePhoto(locked, 'p1', 's1', 's2', canvas, placeOn('s2', 'p1'))).toBe(locked);
  });

  const withCrop = (p: Project, frameId: string, zoom: number): Project => ({
    ...p,
    spreads: p.spreads.map((s) => ({
      ...s,
      frames: s.frames.map((f) => (f.id === frameId ? { ...f, crop: { ...f.crop, zoom } } : f)),
    })),
  });
});

it('numbers printed pages from the right page of the first spread', () => {
  expect([0, 1, 2, 3].map((i) => printedPages(i, 4, {}))).toEqual([[1], [2, 3], [4, 5], [6]]);
});
