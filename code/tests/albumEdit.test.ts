import { describe, expect, it } from 'vitest';
import {
  addSpread,
  applyTemplate,
  canSaveTemplate,
  deleteSpread,
  deleteTemplate,
  moveSpread,
  saveTemplate,
  templatesFor,
} from '@shared/albumEdit';
import { History } from '@shared/history';
import { layoutSpread } from '@shared/layout';
import type { Photo, Project, RectMm, Spread } from '@shared/model';
import { createProject } from '@shared/project';
import { applyCandidate, gridContext, gridPhotos } from '@shared/spreadEdit';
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
  const ctx = gridContext(p, canvas);
  for (const [spread, ids] of [
    ['s1', ['p0', 'p1', 'p2']],
    ['s2', ['p3', 'p4', 'p5']],
  ] as const) {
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

/** All frames inside the zone, and together with the gaps they reach every edge of it. */
function expectFillsZone(spread: Spread, zone: RectMm): void {
  const rects = spread.frames.map((f) => f.rect);
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.w));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  expect(left).toBeCloseTo(zone.x, 6);
  expect(top).toBeCloseTo(zone.y, 6);
  expect(right).toBeCloseTo(zone.x + zone.w, 6);
  expect(bottom).toBeCloseTo(zone.y + zone.h, 6);
  const area = rects.reduce((s, r) => s + r.w * r.h, 0);
  expect(area).toBeGreaterThan(zone.w * zone.h * 0.9); // only the gaps are left empty
}

describe('saved layouts (E10)', () => {
  it('a template applied to a spread with other photo shapes still fills the zone', () => {
    let p = setup();
    const ctx = gridContext(p, canvas);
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
    expectFillsZone(s2, ctx.zone);
    // Same proportions as the source spread: the split ratios carry over.
    const ratios = (node: Spread['tree']): unknown =>
      node?.kind === 'split' ? [node.ratios, node.children.map(ratios)] : 'cell';
    expect(ratios(s2.tree)).toEqual(ratios(p.spreads[0]!.tree));
  });

  it('ignores a template with another photo count, and deletes templates', () => {
    let p = saveTemplate(setup(), 's1', 'Three', 't1');
    expect(applyTemplate(p, 's3', 't1', gridContext(p, canvas))).toBe(p);
    p = deleteTemplate(p, 't1');
    expect(p.savedLayouts).toEqual([]);
  });
});
