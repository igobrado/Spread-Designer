import { describe, expect, it } from 'vitest';
import { addSpread, deleteSpread, moveSpread } from '@shared/albumEdit';
import { settleEnds } from '@shared/albumEnds';
import { toFreeMode } from '@shared/freeEdit';
import { autoDesign, blankPage, printedSide } from '@shared/layout';
import type { Photo, Project } from '@shared/model';
import { createProject } from '@shared/project';
import { addTextBox } from '@shared/text';
import { fraveroProfile } from './helpers';

const canvas = { w: 574, h: 216 };

function album(): Project {
  const photos = Array.from({ length: 16 }, (_, i): Photo => ({
    id: `p${i}`,
    path: `/s/${i}.jpg`,
    size: 1,
    mtime: 0,
    quickHash: 'a'.repeat(40),
    widthPx: i % 3 === 1 ? 4000 : 6000,
    heightPx: i % 3 === 1 ? 6000 : 4000,
    takenAt: `2026-06-20T12:${String(i).padStart(2, '0')}:00`,
    faces: [],
  }));
  const base = createProject({
    name: 'T',
    profile: fraveroProfile(),
    productId: 'soft-book',
    formatId: '30x20',
  });
  const { spreads } = autoDesign(photos, {
    canvas,
    marginMm: 10,
    gapMm: 3,
    gutterZoneMm: 10,
    photosPerSpread: { min: 2, max: 4 },
    targetSpreads: 5,
    productSpreads: { min: 1, max: 60 },
  });
  return { ...base, photos, spreads };
}

function expectBlankPages(p: Project): void {
  p.spreads.forEach((s, i) => {
    const blank = blankPage(canvas, printedSide(i, p.spreads.length, p.settings));
    if (!blank) return;
    for (const { rect: r } of [...s.frames, ...s.texts])
      expect(r.x + r.w <= blank.x + 1e-6 || r.x >= blank.x + blank.w - 1e-6, `spread ${i + 1}`).toBe(true);
  });
}

const width = (p: Project, id: string): number => {
  const rects = p.spreads.find((s) => s.id === id)!.frames.map((f) => f.rect);
  return Math.max(...rects.map((r) => r.x + r.w)) - Math.min(...rects.map((r) => r.x));
};

describe('first and last spread have one page', () => {
  it('the first is a right page, the last a left page, the others have both', () => {
    expect([0, 1, 2].map((i) => printedSide(i, 3, {}))).toEqual(['right', undefined, 'left']);
    expect(printedSide(0, 1, {})).toBe('right');
  });

  it('spreads that become or stop being first or last are laid out again, others stay', () => {
    const p = album();
    expect(p.spreads).toHaveLength(5);
    expectBlankPages(p);
    const ids = p.spreads.map((s) => s.id);

    const moved = settleEnds(p, moveSpread(p, 1, 0), canvas);
    expect(moved.spreads[0]!.id).toBe(ids[1]);
    expectBlankPages(moved);
    expect(moved.spreads[2]).toBe(p.spreads[2]);

    const deleted = settleEnds(p, deleteSpread(p, ids[4]!), canvas);
    expectBlankPages(deleted);

    // A new last spread: the old one gets both pages.
    const added = settleEnds(p, addSpread(p, 5, 'new'), canvas);
    expectBlankPages(added);
    expect(width(added, ids[4]!)).toBeGreaterThan(width(p, ids[4]!));
    expect(added.spreads[4]!.frames.map((f) => f.photoId).sort()).toEqual(
      p.spreads[4]!.frames.map((f) => f.photoId).sort(),
    );
  });

  it('a free spread and its text move onto the printed page in the same shape', () => {
    let p = album();
    const id = p.spreads[1]!.id;
    p = toFreeMode(p, id);
    p = addTextBox(p, id, { x: 20, y: 20, w: 100, h: 30 }, 't1');
    const after = settleEnds(p, moveSpread(p, 1, 0), canvas);
    expect(after.spreads[0]!.mode).toBe('free');
    expectBlankPages(after);
    after.spreads[0]!.frames.forEach((f, i) => {
      const old = p.spreads[1]!.frames[i]!.rect;
      expect(f.rect.w / f.rect.h).toBeCloseTo(old.w / old.h, 6);
    });
  });
});
