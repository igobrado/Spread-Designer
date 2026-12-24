import { describe, expect, it } from 'vitest';
import { setSpreadFull } from '@shared/albumEnds';
import { exportSize, planSpread } from '@shared/exportPlan';
import { changeFormat } from '@shared/formatChange';
import { toFreeMode } from '@shared/freeEdit';
import { chosenFormat, chosenProduct, CUSTOM_FORMAT_ID, isValidCustomSize } from '@shared/lab';
import { autoDesign, blankPage, layoutSpread, printedPages, printedSide, visibleArea } from '@shared/layout';
import type { AlbumEnds } from '@shared/layout';
import type { Photo, Project, RectMm } from '@shared/model';
import { createProject } from '@shared/project';
import {
  applyCandidate,
  gridContext,
  gridPhotos,
  removeFrame,
  setToEdge,
  swapFrames,
} from '@shared/spreadEdit';
import { fraveroProfile } from './helpers';

const profile = fraveroProfile();
const canvas = { w: 574, h: 216 };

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

function album(ends: AlbumEnds = {}): Project {
  const base = createProject({ name: 'T', profile, productId: 'soft-book', formatId: '30x20' }, 'id');
  const { spreads } = autoDesign(photos, {
    canvas,
    marginMm: 10,
    gapMm: 3,
    gutterZoneMm: 10,
    photosPerSpread: { min: 2, max: 4 },
    targetSpreads: 5,
    productSpreads: { min: 1, max: 60 },
    ends,
  });
  return { ...base, settings: { ...base.settings, ...ends } as Project['settings'], photos, spreads };
}

const boxOf = (p: Project, i: number): RectMm => {
  const rects = p.spreads[i]!.frames.map((f) => f.rect);
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rects.map((r) => r.x + r.w)) - x,
    h: Math.max(...rects.map((r) => r.y + r.h)) - y,
  };
};
const expectBox = (box: RectMm, want: RectMm): void => {
  for (const k of ['x', 'y', 'w', 'h'] as const) expect(box[k], k).toBeCloseTo(want[k], 6);
};
/** Share of each photo that shows. */
const shown = (p: Project, i: number): number[] =>
  p.spreads[i]!.frames.map((f) => {
    const photo = photos.find((x) => x.id === f.photoId)!;
    const v = visibleArea(photo, f.rect.w / f.rect.h, f.crop);
    return v.w * v.h;
  });

describe('both pages on the first and last spread', () => {
  it('prints and numbers both pages where asked', () => {
    const full = { firstSpreadFull: true, lastSpreadFull: true };
    expect([0, 1, 2].map((i) => printedSide(i, 3, full))).toEqual([undefined, undefined, undefined]);
    expect(printedSide(0, 1, { firstSpreadFull: true })).toBeUndefined();
    expect([0, 1, 2].map((i) => printedPages(i, 3, full))).toEqual([
      [1, 2],
      [3, 4],
      [5, 6],
    ]);
    expect([0, 1, 2].map((i) => printedPages(i, 3, { lastSpreadFull: true }))).toEqual([[1], [2, 3], [4, 5]]);
    expect([0, 1, 2].map((i) => printedPages(i, 3, { firstSpreadFull: true }))).toEqual([
      [1, 2],
      [3, 4],
      [5],
    ]);
  });

  it('lays only that spread out again, and back', () => {
    const p = album();
    const first = setSpreadFull(p, 'first', true, canvas);
    expect(boxOf(first, 0).w).toBeGreaterThan(boxOf(p, 0).w);
    expect(boxOf(first, 0).x).toBeLessThan(canvas.w / 2);
    expect(first.spreads.slice(1)).toEqual(p.spreads.slice(1));
    const both = setSpreadFull(first, 'last', true, canvas);
    expect(boxOf(both, 4).x + boxOf(both, 4).w).toBeGreaterThan(canvas.w / 2);
    const back = setSpreadFull(both, 'first', false, canvas);
    expect(back.settings.firstSpreadFull).toBeUndefined();
    expect(boxOf(back, 0).x).toBeGreaterThanOrEqual(canvas.w / 2);
  });

  it('auto-design uses both pages of the first and last spread', () => {
    const p = album({ firstSpreadFull: true, lastSpreadFull: true });
    expect(p.spreads.flatMap((s) => s.frames.map((f) => f.photoId))).toHaveLength(16);
    expect(boxOf(p, 0).x).toBeLessThan(canvas.w / 2);
    expect(boxOf(p, 4).x + boxOf(p, 4).w).toBeGreaterThan(canvas.w / 2);
  });
});

describe('a grid to the page edge', () => {
  const all = { x: 0, y: 0, w: canvas.w, h: canvas.h };

  it('fills both pages, and the printed page only on the first spread', () => {
    const p = album();
    expectBox(boxOf(setToEdge(p, p.spreads[1]!.id, true, canvas), 1), all);
    const first = boxOf(setToEdge(p, p.spreads[0]!.id, true, canvas), 0);
    expectBox(first, { x: canvas.w / 2, y: 0, w: canvas.w / 2, h: canvas.h });
    expect(blankPage(canvas, 'right')!.w).toBeCloseTo(first.x, 6);
  });

  it('stays filled through every edit; switching it off shows the photos whole again', () => {
    const p = album();
    const id = p.spreads[1]!.id;
    const on = setToEdge(p, id, true, canvas);
    expect(Math.min(...shown(on, 1))).toBeLessThan(0.999);
    const ctx = gridContext(on, canvas, id);
    const [a, b] = on.spreads[1]!.frames;
    expectBox(boxOf(swapFrames(on, id, a!.id, b!.id, ctx), 1), all);
    expectBox(boxOf(removeFrame(on, id, a!.id, ctx), 1), all);
    for (const c of layoutSpread(gridPhotos(on, id)!, ctx.zone, ctx).slice(0, 4))
      expectBox(boxOf(applyCandidate(on, id, c), 1), all);

    const off = setToEdge(on, id, false, canvas);
    expect(off.spreads[1]!.toEdge).toBeUndefined();
    for (const s of shown(off, 1)) expect(s).toBeCloseTo(1, 6);
    expect(boxOf(off, 1).y).toBeGreaterThanOrEqual(10 - 1e-6);
  });

  it('is exported to the last pixel', () => {
    const p = album();
    const on = setToEdge(p, p.spreads[1]!.id, true, canvas);
    const size = exportSize(profile, on);
    const { frames } = planSpread(on, 1, size, { fileType: 'jpg', split: 'spread' }, '/o', (a, b) => a + b);
    expect(Math.min(...frames.map((f) => f.left))).toBe(0);
    expect(Math.min(...frames.map((f) => f.top))).toBe(0);
    expect(Math.max(...frames.map((f) => f.left + f.width))).toBe(size.width);
    expect(Math.max(...frames.map((f) => f.top + f.height))).toBe(size.height);
  });
});

describe('an own spread size', () => {
  const custom = {
    productId: 'soft-book',
    formatId: CUSTOM_FORMAT_ID,
    customMm: [500, 250] as [number, number],
  };

  it('gives the pixels of the lab’s DPI', () => {
    expect(chosenFormat(profile, custom)).toMatchObject({ spreadMm: [500, 250], spreadPx: [5906, 2953] });
    expect(isValidCustomSize([500, 10])).toBe(false);
    expect(isValidCustomSize([NaN, 200])).toBe(false);
    const p = createProject({ name: 'C', profile, ...custom }, 'id');
    expect(exportSize(profile, p)).toMatchObject({ width: 5906, height: 2953, widthMm: 500, heightMm: 250 });
    expect(() => createProject({ name: 'C', profile, ...custom, customMm: [0, 0] }, 'id')).toThrow();
  });

  it('has no product', () => {
    expect(chosenProduct(profile, custom)).toBeUndefined();
    expect(chosenProduct(profile, { productId: 'soft-book', formatId: '30x20' })?.id).toBe('soft-book');
  });

  it('an album changes to it and back to a lab format', () => {
    const p = album();
    const id = p.spreads[1]!.id;
    const edge = setToEdge(p, id, true, canvas);
    const after = changeFormat(edge, profile, { profile, ...custom });
    expect(after.lab).toMatchObject({ formatId: CUSTOM_FORMAT_ID, customMm: [500, 250] });
    expectBox(boxOf(after, 1), { x: 0, y: 0, w: 500, h: 250 });
    const back = changeFormat(after, profile, { profile, productId: 'soft-book', formatId: '30x20' });
    expect(back.lab.customMm).toBeUndefined();
    expectBox(boxOf(back, 1), { x: 0, y: 0, w: 574, h: 216 });
  });

  it('a free frame on the page edge stays on it', () => {
    const p = album();
    const id = p.spreads[1]!.id;
    const free = toFreeMode(setToEdge(p, id, true, canvas), id);
    expectBox(boxOf(changeFormat(free, profile, { profile, ...custom }), 1), { x: 0, y: 0, w: 500, h: 250 });
  });
});
