import { describe, expect, it } from 'vitest';
import { applyTemplate, saveTemplate } from '@shared/albumEdit';
import { changeFormat } from '@shared/formatChange';
import { CUSTOM_FORMAT_ID } from '@shared/lab';
import {
  layoutChoices,
  moveDivider,
  visibleArea,
  type LayoutPhoto,
  type SpreadCandidate,
} from '@shared/layout';
import type { Photo, Project, RectMm, Spread } from '@shared/model';
import { createProject } from '@shared/project';
import {
  applyCandidate,
  areaOf,
  gridContext,
  gridParts,
  removeFrame,
  setGridTree,
  setToEdge,
  swapFrames,
} from '@shared/spreadEdit';
import { fraveroProfile } from './helpers';

const canvas = { w: 574, h: 216 };
const profile = fraveroProfile();
const base = createProject({ name: 'T', profile, productId: 'soft-book', formatId: '30x20' }, 'id');
const settings = { ...base.settings, marginMm: 10, gapMm: 3, gutterZoneMm: 10 };
const area = areaOf(settings, canvas, undefined, undefined);

/** 'l' landscape, 'p' portrait. */
const shapes = (s: string): LayoutPhoto[] =>
  [...s].map((c, i) => ({
    id: `p${i}`,
    widthPx: c === 'l' ? 6000 : 4000,
    heightPx: c === 'l' ? 4000 : 6000,
    faces: [],
  }));

const photos = shapes('lplpl').map(({ hero: _, ...p }, i): Photo => ({
  ...p,
  path: `/s/${i}.jpg`,
  size: 1,
  mtime: 0,
  quickHash: 'a'.repeat(40),
  takenAt: `2026-06-20T12:0${i}:00`,
  faces: [],
}));

const all = (c: ReturnType<typeof layoutChoices>): SpreadCandidate[] => [...c.inOrder, ...c.rearranged];
const EPS = 1e-6;
const right = (r: RectMm): number => r.x + r.w;
const bottom = (r: RectMm): number => r.y + r.h;
const onEdge = (r: RectMm): boolean =>
  r.x < EPS || r.y < EPS || right(r) > canvas.w - EPS || bottom(r) > canvas.h - EPS;
const inside = (r: RectMm): boolean =>
  r.x > 10 - EPS && r.y > 10 - EPS && right(r) < canvas.w - 10 + EPS && bottom(r) < canvas.h - 10 + EPS;
const visible = (p: LayoutPhoto, r: RectMm): number => {
  const v = visibleArea(p, r.w / r.h, { zoom: 1, cx: 0.5, cy: 0.5 });
  return v.w * v.h;
};
const overlap = (a: RectMm, b: RectMm): boolean =>
  a.x < right(b) - EPS && b.x < right(a) - EPS && a.y < bottom(b) - EPS && b.y < bottom(a) - EPS;

function projectWith(count: number, candidate?: SpreadCandidate): Project {
  const spread: Spread = {
    id: 's',
    mode: 'grid',
    texts: [],
    frames: photos.slice(0, count).map((p) => ({
      id: `f-${p.id}`,
      photoId: p.id,
      rect: { x: 0, y: 0, w: 1, h: 1 },
      crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 },
    })),
  };
  const full = { ...settings, firstSpreadFull: true, lastSpreadFull: true };
  const p: Project = { ...base, settings: full, photos, spreads: [spread, { ...spread, id: 't' }] };
  return candidate ? applyCandidate(p, 's', candidate) : p;
}
const mixedOf = (count: number): SpreadCandidate => {
  const found = layoutChoices(photos.slice(0, count), area).inOrder.find(
    (c) =>
      typeof c.toEdge === 'string' &&
      c.tree.kind === 'split' &&
      c.tree.dir === 'row' &&
      Object.values(c.rects).filter(onEdge).length === 1,
  );
  if (!found) throw new Error('no mixed layout');
  return found;
};
const spread = (p: Project): Spread => p.spreads[0]!;

describe('layouts offered for a spread', () => {
  it.each(['ll', 'lp', 'lpp', 'lll', 'lplp', 'lllpp', 'lplpll', 'lplplplp'])(
    '%s: whole photos, some to the edge and all to the edge, without overlaps',
    (s) => {
      const list = shapes(s);
      const choices = layoutChoices(list, area);
      const kinds = new Set(choices.inOrder.map((c) => (typeof c.toEdge === 'string' ? 'some' : c.toEdge)));
      expect(kinds).toContain(undefined);
      expect(kinds).toContain('some');
      expect(kinds).toContain(true);
      for (const c of all(choices)) {
        const rects = Object.values(c.rects);
        expect(rects).toHaveLength(list.length);
        rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
        for (const p of list) {
          const r = c.rects[p.id]!;
          expect(visible(p, r)).toBeGreaterThanOrEqual(0.5);
          if (c.toEdge === undefined) expect(inside(r)).toBe(true);
          // Off the edge a photo of a mixed layout is whole and inside the margin.
          if (typeof c.toEdge === 'string' && !onEdge(r)) {
            expect(inside(r)).toBe(true);
            expect(visible(p, r)).toBeCloseTo(1, 6);
          }
        }
        if (typeof c.toEdge === 'string') {
          expect(rects.some(onEdge)).toBe(true);
          expect(rects.every(onEdge)).toBe(false);
        }
      }
    },
  );

  it('offers more than the arrangements in capture order, and none twice', () => {
    const { inOrder, rearranged } = layoutChoices(shapes('lpp'), area);
    expect(inOrder.length).toBeGreaterThan(6);
    expect(rearranged.length).toBeGreaterThan(0);
    const keys = [...inOrder, ...rearranged].map((c) =>
      JSON.stringify(
        Object.entries(c.rects)
          .map(([id, r]) => [id, Math.round(r.x), Math.round(r.y), Math.round(r.w)])
          .sort(),
      ),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('never offers a face in the fold when it can be avoided', () => {
    const list = shapes('lpl').map((p) => ({ ...p, faces: [{ x: 0.4, y: 0.3, w: 0.2, h: 0.2 }] }));
    for (const c of all(layoutChoices(list, area))) expect(c.parts.facesInGutter).toBe(0);
  });

  it('stays on the printed page of the first spread', () => {
    const page = areaOf(settings, canvas, 'right', undefined);
    for (const c of all(layoutChoices(shapes('lpp'), page)))
      for (const r of Object.values(c.rects)) expect(r.x).toBeGreaterThanOrEqual(287 - EPS);
  });

  it('handles one photo and gives the same result every time', () => {
    expect(layoutChoices(shapes('l'), area).inOrder.length).toBeGreaterThan(0);
    expect(layoutChoices(shapes('lplp'), area)).toEqual(layoutChoices(shapes('lplp'), area));
  });

  it('is quick enough to follow the open spread', () => {
    layoutChoices(shapes('lplplplp'), area);
    for (const s of ['lplp', 'lplpl', 'lplplp', 'lplplpl', 'lplplplp']) {
      const start = performance.now();
      layoutChoices(shapes(s), area);
      const ms = performance.now() - start;
      if (process.env.SHOW_MS) process.stderr.write(`${s} ${Math.round(ms)} ms\n`);
      expect(ms).toBeLessThan(process.env.CI ? 5000 : 1000);
    }
  });
});

describe('editing a spread with some photos to the edge', () => {
  it('keeps its shape through a swap, and becomes whole when the edge photo goes', () => {
    const c = mixedOf(3);
    let p = projectWith(3, c);
    expect(spread(p).toEdge).toBe(c.toEdge);
    const edge = spread(p).frames.find((f) => onEdge(f.rect))!;
    const other = spread(p).frames.find((f) => !onEdge(f.rect))!;
    p = swapFrames(p, 's', edge.id, other.id, gridContext(p, canvas, 's'));
    const now = spread(p).frames.find((f) => f.id === other.id)!;
    expect(now.rect).toEqual(edge.rect);
    expect(spread(p).frames.filter((f) => onEdge(f.rect))).toHaveLength(1);

    p = removeFrame(p, 's', other.id, gridContext(p, canvas, 's'));
    expect(spread(p).toEdge).toBeUndefined();
    for (const f of spread(p).frames) expect(inside(f.rect)).toBe(true);
  });

  it('moves a divider in one part and leaves the other part alone', () => {
    const p = projectWith(4, mixedOf(4));
    const parts = gridParts(spread(p));
    expect(parts).toHaveLength(2);
    const part = parts.find((x) => x.tree.kind === 'split')!;
    const tree = moveDivider(part.tree, part.box, 3, [], 0, 8);
    const next = setGridTree(p, 's', tree, part.box, 3, part.path);
    const moved = spread(next).frames.filter(
      (f, i) => f.rect.w !== spread(p).frames[i]!.rect.w || f.rect.h !== spread(p).frames[i]!.rect.h,
    );
    expect(moved.length).toBeGreaterThan(0);
    const edgeRects = (x: Project): RectMm[] =>
      spread(x)
        .frames.map((f) => f.rect)
        .filter(onEdge);
    expect(edgeRects(next)).toEqual(edgeRects(p));
    expect(gridParts(spread(next))).toHaveLength(2);
  });

  it('can be sent all to the edge and back inside the margin', () => {
    const p = projectWith(3, mixedOf(3));
    const all = setToEdge(p, 's', true, canvas);
    expect(spread(all).toEdge).toBe(true);
    expect(Math.max(...spread(all).frames.map((f) => right(f.rect)))).toBeCloseTo(canvas.w, 6);
    const none = setToEdge(all, 's', false, canvas);
    expect(spread(none).toEdge).toBeUndefined();
    for (const f of spread(none).frames) expect(inside(f.rect)).toBe(true);
  });

  it('follows a new format and a saved layout', () => {
    const p = projectWith(3, mixedOf(3));
    const before = spread(p).frames.map((f) => onEdge(f.rect));
    const saved = saveTemplate(p, 's', 'Mine', 'tpl');
    const applied = applyTemplate(saved, 't', 'tpl', gridContext(saved, canvas, 't'));
    expect(applied.spreads[1]!.toEdge).toBe(spread(p).toEdge);
    expect(applied.spreads[1]!.frames.map((f) => onEdge(f.rect))).toEqual(before);

    const bigger = changeFormat(p, profile, {
      profile,
      productId: 'soft-book',
      formatId: CUSTOM_FORMAT_ID,
      customMm: [700, 300],
    });
    const edge = spread(bigger).frames[before.indexOf(true)]!.rect;
    expect(edge.h).toBeCloseTo(300, 6);
    expect(edge.y).toBeCloseTo(0, 6);
  });
});
