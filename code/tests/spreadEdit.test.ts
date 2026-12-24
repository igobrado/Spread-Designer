import { describe, expect, it } from 'vitest';
import {
  clampCrop,
  layoutByRatios,
  layoutSpread,
  MIN_CELL_MM,
  moveDivider,
  photoPlacement,
  visibleArea,
} from '@shared/layout';
import type { Photo, Project, RectMm, Spread } from '@shared/model';
import { createProject } from '@shared/project';
import {
  applyCandidate,
  gridContext,
  gridParts,
  gridPhotos,
  removeFrame,
  setFrameCrop,
  setGridTree,
  swapFrames,
} from '@shared/spreadEdit';
import { fraveroProfile } from './helpers';

const canvas = { w: 574, h: 216 };
const EPS = 1e-6;

function photo(i: number, portrait = i % 3 === 1): Photo {
  return {
    id: `p${i}`,
    path: `/s/${i}.jpg`,
    size: 1,
    mtime: 0,
    quickHash: 'a'.repeat(40),
    widthPx: portrait ? 4000 : 6000,
    heightPx: portrait ? 6000 : 4000,
    takenAt: `2026-06-20T12:00:${String(i).padStart(2, '0')}`,
    faces: i % 2 ? [{ x: 0.6, y: 0.2, w: 0.1, h: 0.15 }] : [],
  };
}

/** A project with `count` photos and one grid spread laid out with the first `onSpread`. */
function setup(count: number, onSpread: number): Project {
  const base = createProject(
    { name: 'T', profile: fraveroProfile(), productId: 'soft-book', formatId: '30x20' },
    'id',
  );
  const project: Project = {
    ...base,
    photos: Array.from({ length: count }, (_, i) => photo(i)),
    spreads: [{ id: 's', mode: 'grid', frames: [], texts: [] }],
  };
  return addPhoto(project, ...Array.from({ length: onSpread }, (_, i) => `p${i}`));
}

let ids = 0;
const newId = (): string => `f${ids++}`;

function addPhoto(project: Project, ...photoIds: string[]): Project {
  const ctx = gridContext(project, canvas, 's');
  let p = project;
  for (const id of photoIds) {
    const photos = gridPhotos(p, 's', id);
    if (!photos) throw new Error(`cannot add ${id}`);
    p = applyCandidate(
      p,
      's',
      layoutSpread(photos, ctx.zone, { gapMm: ctx.gapMm, gutterZoneMm: ctx.gutterZoneMm })[0]!,
      newId,
    );
  }
  return p;
}

const spreadOf = (p: Project): Spread => p.spreads[0]!;

const overlap = (a0: number, a1: number, b0: number, b1: number): number =>
  Math.min(a1, b1) - Math.max(a0, b0);

/** Every frame inside the zone, no overlaps, and every nearest neighbour exactly one gap away. */
function expectEqualGaps(spread: Spread, zone: RectMm, gap: number): void {
  const rects = spread.frames.map((f) => f.rect);
  for (const a of rects) {
    expect(a.x).toBeGreaterThanOrEqual(zone.x - EPS);
    expect(a.y).toBeGreaterThanOrEqual(zone.y - EPS);
    expect(a.x + a.w).toBeLessThanOrEqual(zone.x + zone.w + EPS);
    expect(a.y + a.h).toBeLessThanOrEqual(zone.y + zone.h + EPS);
    const right = rects
      .filter((b) => b !== a && overlap(a.y, a.y + a.h, b.y, b.y + b.h) > 0.01 && b.x >= a.x + a.w - EPS)
      .map((b) => b.x - (a.x + a.w));
    const below = rects
      .filter((b) => b !== a && overlap(a.x, a.x + a.w, b.x, b.x + b.w) > 0.01 && b.y >= a.y + a.h - EPS)
      .map((b) => b.y - (a.y + a.h));
    if (right.length) expect(Math.min(...right)).toBeCloseTo(gap, 6);
    if (below.length) expect(Math.min(...below)).toBeCloseTo(gap, 6);
    for (const b of rects) {
      if (b === a) continue;
      const ox = overlap(a.x, a.x + a.w, b.x, b.x + b.w);
      const oy = overlap(a.y, a.y + a.h, b.y, b.y + b.h);
      expect(ox > EPS && oy > EPS).toBe(false);
    }
  }
}

/** True when no frame shows space outside its photo, at its rotation. */
function covers(p: Photo, rect: { w: number; h: number }, crop: Spread['frames'][number]['crop']): boolean {
  const place = photoPlacement(p, rect, crop);
  const t = (-crop.rotation * Math.PI) / 180;
  return [
    [-rect.w / 2, -rect.h / 2],
    [rect.w / 2, -rect.h / 2],
    [rect.w / 2, rect.h / 2],
    [-rect.w / 2, rect.h / 2],
  ].every(([dx, dy]) => {
    // Frame corner in the photo's own (unrotated) axes.
    const x = place.originX + dx! * Math.cos(t) - dy! * Math.sin(t);
    const y = place.originY + dx! * Math.sin(t) + dy! * Math.cos(t);
    return x >= -1e-6 && y >= -1e-6 && x <= place.width + 1e-6 && y <= place.height + 1e-6;
  });
}

describe('smart grid editing (E1–E4)', () => {
  it('keeps equal gaps after adding, swapping, moving a divider and removing', () => {
    let p = setup(8, 4);
    const ctx = gridContext(p, canvas, 's');
    expectEqualGaps(spreadOf(p), ctx.zone, ctx.gapMm);

    // Add (E1): a new leaf, laid out again.
    const before = new Map(spreadOf(p).frames.map((f) => [f.photoId, f.id]));
    p = addPhoto(p, 'p5');
    expect(spreadOf(p).frames).toHaveLength(5);
    for (const f of spreadOf(p).frames) if (before.has(f.photoId)) expect(f.id).toBe(before.get(f.photoId));
    expectEqualGaps(spreadOf(p), ctx.zone, ctx.gapMm);

    // Swap (E2): the two photos trade places.
    const [a, b] = spreadOf(p).frames;
    const aCentre = a!.rect.x + a!.rect.w / 2;
    const bCentre = b!.rect.x + b!.rect.w / 2;
    p = swapFrames(p, 's', a!.id, b!.id, ctx);
    const a2 = spreadOf(p).frames.find((f) => f.id === a!.id)!;
    const b2 = spreadOf(p).frames.find((f) => f.id === b!.id)!;
    expect(a2.photoId).toBe(a!.photoId);
    expect(Math.sign(a2.rect.x + a2.rect.w / 2 - (b2.rect.x + b2.rect.w / 2))).toBe(
      Math.sign(bCentre - aCentre),
    );
    expectEqualGaps(spreadOf(p), ctx.zone, ctx.gapMm);

    // Divider (E3): only the two neighbours change.
    const spread = spreadOf(p);
    const box = gridParts(spread)[0]!.box;
    const { dividers, rects } = layoutByRatios(spread.tree!, box, ctx.gapMm);
    const divider = dividers[0]!;
    p = setGridTree(
      p,
      's',
      moveDivider(spread.tree!, box, ctx.gapMm, divider.path, divider.index, 12),
      box,
      ctx.gapMm,
    );
    expectEqualGaps(spreadOf(p), ctx.zone, ctx.gapMm);
    const moved = layoutByRatios(spreadOf(p).tree!, box, ctx.gapMm).dividers[0]!;
    const along = divider.dir === 'row' ? 'x' : 'y';
    expect(moved.rect[along]).toBeCloseTo(divider.rect[along] + 12, 6);
    expect(Object.keys(rects).sort()).toEqual(
      spreadOf(p)
        .frames.map((f) => f.id)
        .sort(),
    );

    // Remove (E1): the others close the space.
    p = removeFrame(p, 's', spreadOf(p).frames[2]!.id, ctx);
    expect(spreadOf(p).frames).toHaveLength(4);
    expectEqualGaps(spreadOf(p), ctx.zone, ctx.gapMm);

    // Every photo still covers its frame after all of that.
    const photos = new Map(p.photos.map((ph) => [ph.id, ph]));
    for (const f of spreadOf(p).frames) expect(covers(photos.get(f.photoId!)!, f.rect, f.crop)).toBe(true);
  });

  it('stops a divider before a frame gets thinner than the minimum', () => {
    const p = setup(3, 3);
    const spread = spreadOf(p);
    const box = gridParts(spread)[0]!.box;
    const gap = p.settings.gapMm;
    for (const delta of [-1000, 1000]) {
      for (const d of layoutByRatios(spread.tree!, box, gap).dividers) {
        const tree = moveDivider(spread.tree!, box, gap, d.path, d.index, delta);
        for (const r of Object.values(layoutByRatios(tree, box, gap).rects)) {
          expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(MIN_CELL_MM - EPS);
        }
      }
    }
  });

  it('refuses a photo already on the spread and a ninth photo', () => {
    const p = setup(10, 8);
    expect(gridPhotos(p, 's', 'p0')).toBeUndefined();
    expect(gridPhotos(p, 's', 'p9')).toBeUndefined();
  });

  it('removing the last frame leaves an empty grid spread that can take photos again', () => {
    let p = setup(2, 1);
    const ctx = gridContext(p, canvas, 's');
    p = removeFrame(p, 's', spreadOf(p).frames[0]!.id, ctx);
    expect(spreadOf(p).frames).toEqual([]);
    expect(spreadOf(p).tree).toBeUndefined();
    p = addPhoto(p, 'p1');
    expect(spreadOf(p).frames).toHaveLength(1);
  });

  it('swaps photos between frames of a free spread', () => {
    let p = setup(3, 2);
    const { tree: _, ...free } = spreadOf(p);
    p = { ...p, spreads: [{ ...free, mode: 'free' }] };
    const [a, b] = spreadOf(p).frames;
    p = swapFrames(p, 's', a!.id, b!.id, gridContext(p, canvas, 's'));
    expect(spreadOf(p).frames[0]!.rect).toEqual(a!.rect);
    expect(spreadOf(p).frames[0]!.photoId).toBe(b!.photoId);
    expect(spreadOf(p).frames[1]!.photoId).toBe(a!.photoId);
  });
});

describe('pan, zoom and rotation never leave empty space (E4)', () => {
  it('clamps any crop so the photo covers the frame', () => {
    let seed = 7;
    const rand = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 500; i++) {
      const p = photo(i, rand() < 0.4);
      const frame = { w: 20 + rand() * 200, h: 20 + rand() * 180 };
      const crop = clampCrop(p, frame, {
        zoom: rand() * 4,
        cx: rand() * 1.6 - 0.3,
        cy: rand() * 1.6 - 0.3,
        rotation: i % 3 ? rand() * 90 - 45 : 0,
      });
      expect(crop.zoom).toBeGreaterThanOrEqual(1);
      expect(covers(p, frame, crop)).toBe(true);
      if (crop.rotation === 0) {
        const area = visibleArea(p, frame.w / frame.h, crop);
        expect(area.x).toBeGreaterThanOrEqual(-EPS);
        expect(area.x + area.w).toBeLessThanOrEqual(1 + EPS);
      }
    }
  });

  it('stores the clamped crop and ignores a change that clamps to the same crop', () => {
    const p = setup(2, 1);
    const frame = spreadOf(p).frames[0]!;
    const panned = setFrameCrop(p, 's', frame.id, { ...frame.crop, cx: -5, zoom: 2 });
    const crop = spreadOf(panned).frames[0]!.crop;
    expect(crop.zoom).toBe(2);
    expect(crop.cx).toBeCloseTo(0.25, 6); // half of the visible width at zoom 2
    expect(setFrameCrop(panned, 's', frame.id, { ...crop, cx: -9 })).toBe(panned);
  });
});

describe('layout changes keep crop edits', () => {
  it('adding a photo keeps a zoomed or rotated crop of the others', () => {
    let p = setup(4, 2);
    const frame = spreadOf(p).frames[0]!;
    p = setFrameCrop(p, 's', frame.id, { ...frame.crop, zoom: 1.5, rotation: 5 });
    p = addPhoto(p, 'p3');
    const kept = spreadOf(p).frames.find((f) => f.id === frame.id)!;
    expect(kept.crop.zoom).toBe(1.5);
    expect(kept.crop.rotation).toBe(5);
  });
});
