import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getFormat,
  getProduct,
  isSpreadCountInRange,
  mmToPx,
  pxToMm,
  spreadSizeMm,
  validateLabProfile,
  type LabProfile,
} from '@shared/lab';

const raw: unknown = JSON.parse(
  readFileSync(resolve(__dirname, '../resources/presets/fravero-prophoto.json'), 'utf-8'),
);
const clone = (): Record<string, unknown> => structuredClone(raw) as Record<string, unknown>;

function fravero(): LabProfile {
  const result = validateLabProfile(raw);
  if (!result.ok) throw new Error(result.errors.join('\n'));
  return result.value;
}

describe('Fravero Prophoto profile', () => {
  it('passes validation', () => {
    expect(validateLabProfile(raw)).toMatchObject({ ok: true });
  });

  it('has the 7 brochure products and 22 formats', () => {
    const profile = fravero();
    expect(profile.products.map((p) => p.id)).toEqual([
      'photobook',
      'photobook-leather',
      'soft-book',
      'editorial-book',
      'wedding-book',
      'coffee-table-book',
      'pocket-book',
    ]);
    expect(profile.products.flatMap((p) => p.formats)).toHaveLength(22);
  });

  it('mm and px agree within 1 px at 300 DPI for every format', () => {
    for (const product of fravero().products) {
      for (const format of product.formats) {
        const [wMm, hMm] = format.spreadMm;
        const [wPx, hPx] = format.spreadPx;
        expect(Math.abs(mmToPx(wMm, 300) - wPx), `${product.id} ${format.id} width`).toBeLessThanOrEqual(1);
        expect(Math.abs(mmToPx(hMm, 300) - hPx), `${product.id} ${format.id} height`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('matches the SmartAlbums export for Soft book 30×20', () => {
    expect(getFormat(fravero(), 'soft-book', '30x20')?.spreadPx).toEqual([6780, 2551]);
  });
});

describe('unit conversion', () => {
  it('converts 25.4 mm to the DPI in pixels and back', () => {
    expect(mmToPx(25.4, 300)).toBeCloseTo(300);
    expect(pxToMm(300, 300)).toBeCloseTo(25.4);
    expect(pxToMm(mmToPx(574, 300), 300)).toBeCloseTo(574);
  });
});

describe('lookups', () => {
  it('returns the spread size of a format', () => {
    expect(spreadSizeMm(fravero(), 'coffee-table-book', '30x30')).toEqual({ width: 603, height: 305 });
  });

  it('throws for an unknown format', () => {
    expect(() => spreadSizeMm(fravero(), 'soft-book', '99x99')).toThrow(/99x99/);
    expect(getFormat(fravero(), 'nope', '30x20')).toBeUndefined();
  });

  it('checks the spread count range', () => {
    const softBook = getProduct(fravero(), 'soft-book');
    expect(softBook).toBeDefined();
    if (!softBook) return;
    expect(isSpreadCountInRange(softBook, 11)).toBe(false);
    expect(isSpreadCountInRange(softBook, 12)).toBe(true);
    expect(isSpreadCountInRange(softBook, 60)).toBe(true);
    expect(isSpreadCountInRange(softBook, 61)).toBe(false);
  });
});

describe('validation errors name the field path', () => {
  it('rejects a non-object', () => {
    expect(validateLabProfile(42)).toEqual({ ok: false, errors: ['(root): expected an object'] });
  });

  it('reports a missing format size', () => {
    const p = clone();
    const products = p['products'] as { formats: Record<string, unknown>[] }[];
    delete products[2]!.formats[1]!['spreadMm'];
    const result = validateLabProfile(p);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('products[2].formats[1].spreadMm: expected an array');
  });

  it('reports px that do not match mm', () => {
    const p = clone();
    const products = p['products'] as { formats: { spreadPx: number[] }[] }[];
    products[0]!.formats[0]!.spreadPx = [4000, 1831];
    const result = validateLabProfile(p);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/^products\[0\]\.formats\[0\]\.spreadPx\[0\]: 4000 px/);
  });

  it('reports bad binding, inverted spread range and duplicate ids', () => {
    const p = clone();
    const products = p['products'] as Record<string, unknown>[];
    products[0]!['binding'] = 'spiral';
    products[1]!['spreads'] = { min: 50, max: 10 };
    products[2]!['id'] = 'photobook';
    const result = validateLabProfile(p);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'products[0].binding: expected one of magazine, layflat',
          'products[1].spreads: min is greater than max',
          'products[2].id: duplicate product id "photobook"',
        ]),
      );
    }
  });
});
