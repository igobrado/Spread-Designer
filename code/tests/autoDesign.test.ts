import { describe, expect, it } from 'vitest';
import { autoDesign, planSpreads, suggestedSpreads, type AutoDesignOptions } from '@shared/layout';
import type { Photo } from '@shared/model';

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` photos, shuffled so the input order is not the capture order. */
function shoot(count: number, seed = 1, heroes: number[] = []): Photo[] {
  const next = rng(seed);
  const base = Date.UTC(2026, 5, 20, 12);
  const photos = Array.from({ length: count }, (_, i): Photo => {
    const portrait = next() < 0.35;
    return {
      id: `p${String(i).padStart(3, '0')}`,
      path: `/shoot/${i}.jpg`,
      size: 1,
      mtime: 0,
      quickHash: 'a'.repeat(40),
      widthPx: portrait ? 4000 : 6000,
      heightPx: portrait ? 6000 : 4000,
      takenAt: new Date(base + i * 45_000).toISOString().slice(0, 19),
      faces: next() < 0.5 ? [{ x: 0.4, y: 0.2, w: 0.1, h: 0.15 }] : [],
      ...(heroes.includes(i) ? { hero: true } : {}),
    };
  });
  return photos.sort(() => next() - 0.5);
}

const softBook: Omit<AutoDesignOptions, 'targetSpreads' | 'photosPerSpread'> = {
  canvas: { w: 574, h: 216 },
  marginMm: 10,
  gapMm: 3,
  gutterZoneMm: 10,
  productSpreads: { min: 10, max: 40 },
};

const counter = (): (() => string) => {
  let n = 0;
  return () => `id${n++}`;
};

/** Photo ids in album order: spread by spread, frames in reading order. */
const albumOrder = (spreads: { frames: { photoId?: string }[] }[]): string[] =>
  spreads.flatMap((s) => s.frames.map((f) => f.photoId ?? ''));

describe('auto-design of the whole album (A1, A2)', () => {
  it('lays out 300 photos in 40 spreads in under 5 s, in capture order, inside the margin', () => {
    const photos = shoot(300, 3, [40, 41, 150]);
    const start = performance.now();
    const { spreads, warnings } = autoDesign(photos, {
      ...softBook,
      targetSpreads: 40,
      photosPerSpread: { min: 4, max: 8 },
    });
    expect(performance.now() - start).toBeLessThan(5000);
    expect(spreads).toHaveLength(40);
    expect(warnings).toEqual([]);

    const order = albumOrder(spreads);
    expect(order).toEqual([...photos].sort((a, b) => a.takenAt!.localeCompare(b.takenAt!)).map((p) => p.id));

    for (const s of spreads) {
      for (const f of s.frames) {
        expect(f.rect.x).toBeGreaterThanOrEqual(10 - 1e-6);
        expect(f.rect.y).toBeGreaterThanOrEqual(10 - 1e-6);
        expect(f.rect.x + f.rect.w).toBeLessThanOrEqual(564 + 1e-6);
        expect(f.rect.y + f.rect.h).toBeLessThanOrEqual(206 + 1e-6);
      }
      if (s.mode === 'grid') expect(s.tree).toBeDefined();
    }
  });

  it('starts on the right page and ends on the left one', () => {
    for (const heroes of [[], [0, 59]]) {
      const { spreads } = autoDesign(shoot(60, 5, heroes), {
        ...softBook,
        targetSpreads: 12,
        photosPerSpread: { min: 3, max: 6 },
      });
      const [first, last] = [spreads[0]!, spreads.at(-1)!];
      expect(first.frames.length).toBeGreaterThan(0);
      expect(last.frames.length).toBeGreaterThan(0);
      for (const f of first.frames) expect(f.rect.x).toBeGreaterThanOrEqual(297 - 1e-6);
      for (const f of last.frames) expect(f.rect.x + f.rect.w).toBeLessThanOrEqual(277 + 1e-6);
      expect([first.mode, last.mode]).toEqual(['grid', 'grid']);
      expect(albumOrder(spreads)).toHaveLength(60);
    }
  });

  it('gives each hero photo a page of its own', () => {
    const photos = shoot(60, 5, [10, 33]);
    const { spreads } = autoDesign(photos, {
      ...softBook,
      targetSpreads: 12,
      photosPerSpread: { min: 3, max: 6 },
    });
    for (const heroId of ['p010', 'p033']) {
      const spread = spreads.find((s) => s.frames.some((f) => f.photoId === heroId))!;
      const hero = spread.frames.find((f) => f.photoId === heroId)!;
      const heroLeft = hero.rect.x + hero.rect.w <= 287;
      for (const f of spread.frames) {
        if (f === hero) continue;
        // Every other photo sits on the other page.
        if (heroLeft) expect(f.rect.x).toBeGreaterThanOrEqual(287);
        else expect(f.rect.x + f.rect.w).toBeLessThanOrEqual(287);
      }
    }
  });

  it('warns when the photos need more spreads than the product allows', () => {
    const { spreads, warnings } = autoDesign(shoot(300), {
      ...softBook,
      targetSpreads: 40,
      photosPerSpread: { min: 2, max: 6 },
    });
    // 49 spreads hold 47 × 6 + 2 × 3 = 288 photos, too few.
    expect(spreads).toHaveLength(51);
    expect(warnings).toEqual([
      { kind: 'target-changed', target: 40, count: 51 },
      { kind: 'too-many-spreads', count: 51, max: 40 },
    ]);
  });

  it('warns when there are too few photos for the product minimum', () => {
    const { spreads, warnings } = autoDesign(shoot(12), {
      ...softBook,
      targetSpreads: 10,
      photosPerSpread: { min: 3, max: 6 },
    });
    expect(spreads).toHaveLength(5);
    expect(warnings).toContainEqual({ kind: 'too-few-spreads', count: 5, min: 10 });
  });

  it('still designs the album when min…max cannot be met exactly', () => {
    const { spreads } = autoDesign(shoot(33), {
      ...softBook,
      targetSpreads: 10,
      photosPerSpread: { min: 4, max: 4 },
    });
    expect(spreads).toHaveLength(10);
    expect(albumOrder(spreads)).toHaveLength(33);
  });

  it('gives the same album for the same input', () => {
    const photos = shoot(80, 9, [20]);
    const opts = { ...softBook, targetSpreads: 15, photosPerSpread: { min: 3, max: 7 } };
    expect(autoDesign(photos, opts, counter())).toEqual(autoDesign(photos, opts, counter()));
  });

  it('follows the camera clock offsets', () => {
    const photos = shoot(10).map((p, i) => ({ ...p, camera: i % 2 ? 'B' : 'A' }));
    const opts = { ...softBook, targetSpreads: 2, photosPerSpread: { min: 5, max: 5 } };
    const plain = albumOrder(autoDesign(photos, opts).spreads);
    const shifted = albumOrder(autoDesign(photos, { ...opts, cameraOffsetsSec: { B: 3600 } }).spreads);
    expect(shifted).not.toEqual(plain);
    expect(shifted.slice(-3).every((id) => photos.find((p) => p.id === id)!.camera === 'B')).toBe(true);
  });
});

describe('planSpreads', () => {
  it('keeps runs even and inside min…max', () => {
    const plans = planSpreads(new Array(23).fill(false), 5, { min: 3, max: 6 })!;
    const sizes = plans.map((p) => p.end - p.start);
    for (const size of sizes.slice(1, -1)) expect([5, 6]).toContain(size);
    for (const size of [sizes[0], sizes.at(-1)]) expect(size).toBe(3); // one page each
    expect(plans.at(-1)!.end).toBe(23);
    expect(planSpreads(new Array(23).fill(false), 2, { min: 3, max: 6 })).toBeUndefined();
  });

  it('suggests a spread count inside the product range', () => {
    expect(suggestedSpreads(300, { min: 4, max: 8 }, { min: 10, max: 40 })).toBe(40);
    expect(suggestedSpreads(30, { min: 4, max: 8 }, { min: 10, max: 40 })).toBe(10);
    expect(suggestedSpreads(500, { min: 4, max: 8 }, { min: 10, max: 40 })).toBe(40);
  });
});
