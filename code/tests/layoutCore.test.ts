import { describe, expect, it } from 'vitest';
import type { LayoutNode, RectMm } from '@shared/model';
import {
  affineOf,
  cellIds,
  cropForCell,
  cropFraction,
  effectiveDpi,
  fitTree,
  heightAt,
  visibleArea,
  zoneOf,
} from '@shared/layout';

const cell = (frameId: string): LayoutNode => ({ kind: 'cell', frameId });
const split = (dir: 'row' | 'column', ...children: LayoutNode[]): LayoutNode => ({
  kind: 'split',
  dir,
  ratios: children.map(() => 1 / children.length),
  children,
});

/** Small deterministic PRNG so property failures can be replayed. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomTree(
  next: () => number,
  leaves: number,
  dir: 'row' | 'column',
  ids: { n: number },
): LayoutNode {
  if (leaves === 1) return cell(`f${ids.n++}`);
  const parts = Math.min(leaves, 2 + Math.floor(next() * 2));
  const sizes = Array.from({ length: parts }, () => 1);
  for (let left = leaves - parts; left > 0; left--) {
    const i = Math.floor(next() * parts);
    sizes[i] = (sizes[i] ?? 1) + 1;
  }
  const other = dir === 'row' ? 'column' : 'row';
  return split(dir, ...sizes.map((s) => randomTree(next, s, other, ids)));
}

const union = (rects: RectMm[]): RectMm => {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rects.map((r) => r.x + r.w)) - x,
    h: Math.max(...rects.map((r) => r.y + r.h)) - y,
  };
};

/** Soft book 30×20: 574 × 216 mm, 10 mm margin. */
const zone = zoneOf({ w: 574, h: 216 }, 10);
const GAP = 3;

describe('affine description (architecture §6.1)', () => {
  it('a row of 3:2, 2:3, 2:3 that is 580 mm wide with 5 mm gaps is 201.2 mm high', () => {
    const aspects: Record<string, number> = { a: 3 / 2, b: 2 / 3, c: 2 / 3 };
    const row = split('row', cell('a'), cell('b'), cell('c'));
    expect(
      heightAt(
        affineOf(row, (id) => aspects[id]!, 5),
        580,
      ),
    ).toBeCloseTo(201.2, 1);
  });

  it('a column of two 3:2 photos has half the aspect and loses the gap', () => {
    const col = split('column', cell('a'), cell('b'));
    const a = affineOf(col, () => 1.5, 4);
    expect(a.alpha).toBeCloseTo(0.75);
    expect(a.beta).toBeCloseTo(-0.75 * 4);
  });
});

describe('fitting a tree into the zone (architecture §6.2)', () => {
  it('fills the zone when the photo shapes allow it and stores ratios', () => {
    const tree = split('row', cell('a'), cell('b'));
    const fit = fitTree(tree, () => (zone.w - GAP) / 2 / zone.h, zone, GAP);
    expect(fit.filled).toBe(true);
    expect(fit.rects.a!.w + GAP + fit.rects.b!.w).toBeCloseTo(zone.w, 6);
    expect(fit.rects.a!.h).toBeCloseTo(zone.h, 6);
    expect(fit.tree.kind === 'split' && fit.tree.ratios).toEqual([0.5, 0.5]);
  });

  it('centres the layout uncropped when it cannot fill the zone', () => {
    const fit = fitTree(cell('a'), () => 2 / 3, zone, GAP);
    expect(fit.filled).toBe(false);
    const r = fit.rects.a!;
    expect(r.h).toBeCloseTo(zone.h, 6);
    expect(r.x + r.w / 2).toBeCloseTo(zone.x + zone.w / 2, 6);
    expect(cropFraction(2 / 3, r.w / r.h)).toBeCloseTo(0, 6);
  });

  it('keeps 5×7 photos whole when the layout stays centred, too narrow or too wide', () => {
    const aspects: Record<string, number> = { a: 5 / 7, b: 7 / 5, c: 7 / 5 };
    const narrow = split('row', cell('a'), split('column', cell('b'), cell('c')));
    const wide = split('row', cell('a'), cell('b'), cell('c'));
    for (const [tree, z] of [
      [narrow, zoneOf({ w: 400, h: 150 }, 10)],
      [wide, zoneOf({ w: 220, h: 220 }, 10)],
    ] as const) {
      const fit = fitTree(tree, (id) => aspects[id]!, z, GAP);
      expect(fit.filled).toBe(false);
      for (const [id, r] of Object.entries(fit.rects)) expect(r.w / r.h).toBeCloseTo(aspects[id]!, 6);
    }
  });

  it('property: sizes add up in every split, no cell crops its photo', () => {
    const next = rng(20261222);
    for (let run = 0; run < 500; run++) {
      const leaves = 1 + Math.floor(next() * 8);
      const tree = randomTree(next, leaves, next() < 0.5 ? 'row' : 'column', { n: 0 });
      const aspects = Object.fromEntries(cellIds(tree).map((id) => [id, 0.5 + next() * 1.6]));
      const fit = fitTree(tree, (id) => aspects[id]!, zone, GAP);

      const check = (node: LayoutNode): RectMm => {
        if (node.kind === 'cell') return fit.rects[node.frameId]!;
        const kids = node.children.map(check);
        const box = union(kids);
        const gaps = (kids.length - 1) * GAP;
        if (node.dir === 'row') {
          expect(Math.abs(kids.reduce((s, k) => s + k.w, 0) + gaps - box.w)).toBeLessThan(0.01);
          for (const k of kids) expect(Math.abs(k.h - box.h)).toBeLessThan(0.01);
        } else {
          expect(Math.abs(kids.reduce((s, k) => s + k.h, 0) + gaps - box.h)).toBeLessThan(0.01);
          for (const k of kids) expect(Math.abs(k.w - box.w)).toBeLessThan(0.01);
        }
        return box;
      };
      const all = check(fit.tree);
      expect(all.x).toBeGreaterThanOrEqual(zone.x - 0.01);
      expect(all.y).toBeGreaterThanOrEqual(zone.y - 0.01);
      expect(all.x + all.w).toBeLessThanOrEqual(zone.x + zone.w + 0.01);
      expect(all.y + all.h).toBeLessThanOrEqual(zone.y + zone.h + 0.01);

      for (const [id, r] of Object.entries(fit.rects)) {
        expect(r.w).toBeGreaterThan(0);
        expect(r.h).toBeGreaterThan(0);
        expect(cropFraction(aspects[id]!, r.w / r.h)).toBeLessThan(1e-9);
      }
    }
  });

  it('computes one spread in under 1 ms', () => {
    const tree = split(
      'row',
      split('column', cell('a'), cell('b')),
      cell('c'),
      split('column', cell('d'), split('row', cell('e'), cell('f')), cell('g')),
      cell('h'),
    );
    const aspects: Record<string, number> = {
      a: 1.5,
      b: 1.5,
      c: 0.67,
      d: 1.5,
      e: 0.67,
      f: 0.67,
      g: 1.5,
      h: 0.67,
    };
    for (let i = 0; i < 50; i++) fitTree(tree, (id) => aspects[id]!, zone, GAP); // warm up
    const runs = 1000;
    const start = performance.now();
    for (let i = 0; i < runs; i++) fitTree(tree, (id) => aspects[id]!, zone, GAP);
    expect((performance.now() - start) / runs).toBeLessThan(1);
  });
});

describe('photo in a cell (architecture §6.6–6.7)', () => {
  const landscape = { widthPx: 6000, heightPx: 4000, faces: [] };

  it('centres on the middle without faces', () => {
    expect(cropForCell(landscape, 1)).toEqual({ zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 });
  });

  it('centres on the faces and keeps the visible area inside the photo', () => {
    const withFaces = { ...landscape, faces: [{ x: 0.55, y: 0.2, w: 0.1, h: 0.15 }] };
    const crop = cropForCell(withFaces, 1);
    expect(crop.cx).toBeCloseTo(0.6, 6);
    const area = visibleArea(withFaces, 1, crop);
    expect(area.w).toBeCloseTo(2 / 3, 6);
    expect(area.x + area.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(area.y).toBeCloseTo(0, 6); // a square cell shows the full height

    const edge = cropForCell({ ...landscape, faces: [{ x: 0.9, y: 0.4, w: 0.1, h: 0.2 }] }, 1);
    expect(edge.cx).toBeCloseTo(1 - 1 / 3, 6);
  });

  it('zoom shrinks the visible area', () => {
    const area = visibleArea(landscape, 1.5, { zoom: 2, cx: 0.5, cy: 0.5 });
    expect(area.w).toBeCloseTo(0.5, 6);
    expect(area.h).toBeCloseTo(0.5, 6);
  });

  it('effective DPI follows the tighter side and the zoom', () => {
    expect(effectiveDpi(landscape, { w: 254, h: 169.333 })).toBeCloseTo(600, 0);
    expect(effectiveDpi(landscape, { w: 254, h: 254 })).toBeCloseTo(400, 0);
    expect(effectiveDpi(landscape, { w: 254, h: 169.333 }, 2)).toBeCloseTo(300, 0);
  });
});
