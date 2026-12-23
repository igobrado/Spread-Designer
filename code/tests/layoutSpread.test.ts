import { describe, expect, it } from 'vitest';
import { cellIds, layoutSpread, topologies, zoneOf, type LayoutPhoto } from '@shared/layout';

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wedding-like mix: mostly 3:2 landscape and 2:3 portrait, some with a face. */
function randomPhotos(next: () => number, count: number, hero = -1): LayoutPhoto[] {
  return Array.from({ length: count }, (_, i) => {
    const portrait = next() < 0.4;
    const face = next() < 0.6;
    return {
      id: `p${i}`,
      widthPx: portrait ? 4000 : 6000,
      heightPx: portrait ? 6000 : 4000,
      faces: face ? [{ x: 0.3 + next() * 0.3, y: 0.15 + next() * 0.3, w: 0.08, h: 0.12 }] : [],
      hero: i === hero,
    };
  });
}

const zone = zoneOf({ w: 574, h: 216 }, 10);
const magazine = { gapMm: 3, gutterZoneMm: 10 };
const area = (r: { w: number; h: number }): number => r.w * r.h;

describe('topology library (architecture §6.3)', () => {
  it('holds every ordered slicing tree for 1–8 photos, leaves in reading order', () => {
    expect([1, 2, 3, 4].map((n) => topologies(n).length)).toEqual([1, 2, 6, 22]);
    for (let n = 1; n <= 8; n++) {
      const trees = topologies(n);
      const keys = new Set(trees.map((t) => JSON.stringify(t)));
      expect(keys.size).toBe(trees.length);
      for (const t of trees) expect(cellIds(t)).toEqual(Array.from({ length: n }, (_, i) => String(i)));
    }
    expect(() => topologies(9)).toThrow(RangeError);
  });
});

describe('layoutSpread (architecture §6.4)', () => {
  it('keeps the chronology and returns the layout first, then variants', () => {
    const photos = randomPhotos(rng(1), 5);
    const candidates = layoutSpread(photos, zone, magazine);
    expect(candidates.length).toBe(12);
    for (const c of candidates) expect(cellIds(c.tree)).toEqual(photos.map((p) => p.id));
    for (let i = 1; i < candidates.length; i++) {
      expect(candidates[i]!.score).toBeGreaterThanOrEqual(candidates[i - 1]!.score);
    }
  });

  it('never crops a photo', () => {
    const next = rng(5);
    for (let run = 0; run < 20; run++) {
      const photos = randomPhotos(next, 1 + Math.floor(next() * 8));
      for (const c of layoutSpread(photos, zone, magazine))
        for (const p of photos)
          expect(c.rects[p.id]!.w / c.rects[p.id]!.h).toBeCloseTo(p.widthPx / p.heightPx, 6);
    }
  });

  it('gives the same result for the same input', () => {
    const photos = randomPhotos(rng(7), 6, 2);
    expect(layoutSpread(photos, zone, magazine)).toEqual(layoutSpread(photos, zone, magazine));
  });

  it('puts no face in the fold when some candidate avoids it (magazine)', () => {
    const next = rng(42);
    let checked = 0;
    for (let run = 0; run < 60; run++) {
      const photos = randomPhotos(next, 1 + Math.floor(next() * 8));
      const all = layoutSpread(photos, zone, { ...magazine, maxCandidates: Infinity });
      if (all.some((c) => c.parts.facesInGutter === 0)) {
        expect(all[0]!.parts.facesInGutter).toBe(0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(30);
  });

  it('a centred face on a one-photo spread is avoided by nothing, so layflat ignores the fold', () => {
    const photo = { id: 'a', widthPx: 6000, heightPx: 2400, faces: [{ x: 0.46, y: 0.3, w: 0.08, h: 0.15 }] };
    expect(layoutSpread([photo], zone, magazine)[0]!.parts.facesInGutter).toBe(1);
    expect(layoutSpread([photo], zone, { gapMm: 3, gutterZoneMm: 0 })[0]!.parts.facesInGutter).toBe(0);
  });

  it('makes the hero photo the largest cell of the best layout', () => {
    const next = rng(99);
    for (let run = 0; run < 40; run++) {
      const count = 2 + Math.floor(next() * 7);
      const hero = Math.floor(next() * count);
      const photos = randomPhotos(next, count, hero);
      const best = layoutSpread(photos, zone, { gapMm: 3, gutterZoneMm: 0 })[0]!;
      const heroArea = area(best.rects[`p${hero}`]!);
      for (const r of Object.values(best.rects)) expect(heroArea).toBeGreaterThanOrEqual(area(r) - 0.01);
    }
  });

  it('with a fold, keeps faces out of it first and the hero largest whenever that allows', () => {
    const next = rng(99);
    for (let run = 0; run < 40; run++) {
      const count = 2 + Math.floor(next() * 7);
      const photos = randomPhotos(next, count, Math.floor(next() * count));
      const all = layoutSpread(photos, zone, { ...magazine, maxCandidates: Infinity });
      if (all.some((c) => c.parts.facesInGutter === 0 && c.parts.heroNotLargest === 0)) {
        expect(all[0]!.parts).toMatchObject({ facesInGutter: 0, heroNotLargest: 0 });
      }
    }
  });

  it('lays out 8 photos in under 50 ms', () => {
    const inputs = [5, 6, 7, 8, 9].map((seed) => randomPhotos(rng(seed), 8, seed % 8));
    const first = performance.now();
    layoutSpread(inputs[0]!, zone, magazine);
    const cold = performance.now() - first;
    const runs = 4;
    const start = performance.now();
    for (let i = 0; i < runs; i++) for (const photos of inputs) layoutSpread(photos, zone, magazine);
    const warm = (performance.now() - start) / (runs * inputs.length);
    // GitHub's shared machines are slower and uneven; the real limits hold on our own computers.
    const slack = process.env['CI'] ? 5 : 1;
    expect(warm).toBeLessThan(50 * slack);
    expect(cold).toBeLessThan(250 * slack); // includes building the topology library once
  });
});
