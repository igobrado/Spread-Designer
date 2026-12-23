import { describe, expect, it } from 'vitest';
import { guidesFor } from '@shared/guides';
import { changeFormat } from '@shared/formatChange';
import { autoDesign, printedSide } from '@shared/layout';
import type { Photo, Project, RectMm } from '@shared/model';
import { createProject } from '@shared/project';
import { addTextBox } from '@shared/text';
import { fraveroProfile } from './helpers';

const profile = fraveroProfile();

const photos: Photo[] = Array.from({ length: 30 }, (_, i) => ({
  id: `p${i}`,
  path: `/s/${i}.jpg`,
  size: 1,
  mtime: 0,
  quickHash: 'a'.repeat(40),
  widthPx: i % 3 === 1 ? 4000 : 6000,
  heightPx: i % 3 === 1 ? 6000 : 4000,
  takenAt: `2026-06-20T12:${String(i).padStart(2, '0')}:00`,
  faces: [],
  ...(i === 7 ? { hero: true } : {}),
}));

function album(): Project {
  const base = createProject({ name: 'T', profile, productId: 'soft-book', formatId: '30x20' }, 'id');
  const { spreads } = autoDesign(photos, {
    canvas: { w: 574, h: 216 },
    marginMm: 10,
    gapMm: 3,
    gutterZoneMm: 10,
    photosPerSpread: { min: 2, max: 5 },
    targetSpreads: 8,
    productSpreads: { min: 1, max: 60 },
  });
  let p: Project = { ...base, photos, spreads };
  p = addTextBox(p, spreads[0]!.id, { x: 400, y: 150, w: 160, h: 50 }, 't1');
  return p;
}

const inside = (r: RectMm, safe: RectMm): boolean =>
  r.x >= safe.x - 1e-6 &&
  r.y >= safe.y - 1e-6 &&
  r.x + r.w <= safe.x + safe.w + 1e-6 &&
  r.y + r.h <= safe.y + safe.h + 1e-6;

describe('changing the format (L4)', () => {
  it('30×20 to 20×20 leaves every frame and text inside the safe zone; trees stay', () => {
    const before = album();
    expect(before.spreads.some((s) => s.mode === 'free')).toBe(true); // the hero spread
    const after = changeFormat(before, profile, { profile, productId: 'soft-book', formatId: '20x20' });
    expect(after.lab.formatId).toBe('20x20');
    for (const [i, spread] of after.spreads.entries()) {
      const side = printedSide(i, after.spreads.length, after.settings);
      const safe = guidesFor({ w: 384, h: 210 }, after.settings, side).safe;
      for (const f of spread.frames) expect(inside(f.rect, safe), `${spread.id}/${f.id}`).toBe(true);
      for (const t of spread.texts) expect(inside(t.rect, safe)).toBe(true);
    }
    // Grid spreads keep their tree shape; every frame still exists.
    const shape = (n: Project['spreads'][number]['tree']): unknown =>
      n?.kind === 'split' ? [n.dir, n.children.map(shape)] : n?.frameId;
    before.spreads.forEach((s, i) => {
      expect(shape(after.spreads[i]!.tree)).toEqual(shape(s.tree));
      expect(after.spreads[i]!.frames.map((f) => f.id)).toEqual(s.frames.map((f) => f.id));
    });
  });

  it('follows the new binding: a layflat product has no fold zone', () => {
    const after = changeFormat(album(), profile, { profile, productId: 'wedding-book', formatId: '30x20' });
    expect(after.settings.gutterZoneMm).toBe(0);
    expect(after.settings.marginMm).toBe(10);
  });

  it('refuses a format the profile does not have', () => {
    expect(() =>
      changeFormat(album(), profile, { profile, productId: 'soft-book', formatId: '99x99' }),
    ).toThrow();
  });
});
