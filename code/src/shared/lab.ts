/** Lab profiles (architecture §5): products and exact spread sizes from the lab's specification. */
import type { Mm, Project } from './model';

export type Binding = 'magazine' | 'layflat';

export interface LabFormat {
  id: string;
  name: string;
  /** Full spread (both pages) including bleed, as the lab specifies it. */
  spreadPx: [number, number];
  spreadMm: [Mm, Mm];
}

export interface LabProduct {
  id: string;
  name: string;
  binding: Binding;
  spreads: { min: number; max: number };
  papers: string[];
  formats: LabFormat[];
}

export interface LabProfile {
  id: string;
  lab: string;
  /** Not a lab: each format is one carousel slide and `spreads` is the number of slides allowed. */
  carousel?: boolean;
  source?: string;
  dpi: number;
  units: 'mm';
  defaults: {
    marginMm: Mm;
    safeZoneMm: Mm;
    gutterZoneMm: Record<Binding, Mm>;
  };
  products: LabProduct[];
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const MM_PER_INCH = 25.4;

export function mmToPx(mm: Mm, dpi: number): number {
  return (mm / MM_PER_INCH) * dpi;
}

export function pxToMm(px: number, dpi: number): Mm {
  return (px / dpi) * MM_PER_INCH;
}

export function getProduct(profile: LabProfile, productId: string): LabProduct | undefined {
  return profile.products.find((p) => p.id === productId);
}

export function getFormat(profile: LabProfile, productId: string, formatId: string): LabFormat | undefined {
  return getProduct(profile, productId)?.formats.find((f) => f.id === formatId);
}

/** `formatId` of a project with its own spread size; never the id of a profile's format (see `slug`). */
export const CUSTOM_FORMAT_ID = '$custom';
export const MIN_SPREAD_MM: Mm = 50;
export const MAX_SPREAD_MM: Mm = 2000;

export const isValidCustomSize = (size: readonly number[]): boolean =>
  size.length === 2 && size.every((v) => Number.isFinite(v) && v >= MIN_SPREAD_MM && v <= MAX_SPREAD_MM);

/** An own spread size as a format; its pixels follow from the lab's DPI. */
export function customFormat(profile: Pick<LabProfile, 'dpi'>, size: readonly [Mm, Mm]): LabFormat {
  const px = (mm: Mm): number => Math.round(mmToPx(mm, profile.dpi));
  return {
    id: CUSTOM_FORMAT_ID,
    name: `${size[0]} × ${size[1]} mm`,
    spreadMm: [size[0], size[1]],
    spreadPx: [px(size[0]), px(size[1])],
  };
}

export type FormatChoice = Pick<Project['lab'], 'productId' | 'formatId' | 'customMm' | 'slides'>;

/** `slides` slides side by side as one format. */
function carouselFormat(slide: LabFormat, slides: number): LabFormat {
  return {
    ...slide,
    spreadPx: [slide.spreadPx[0] * slides, slide.spreadPx[1]],
    spreadMm: [slide.spreadMm[0] * slides, slide.spreadMm[1]],
  };
}

/** The format of a project: its own size, or the one it names in the profile. */
export function chosenFormat(profile: LabProfile, choice: FormatChoice): LabFormat | undefined {
  if (choice.formatId !== CUSTOM_FORMAT_ID) {
    const format = getFormat(profile, choice.productId, choice.formatId);
    return format && choice.slides ? carouselFormat(format, choice.slides) : format;
  }
  return choice.customMm && isValidCustomSize(choice.customMm)
    ? customFormat(profile, choice.customMm)
    : undefined;
}

/** The product of a project; an album with its own size has none to show or to check against. */
export function chosenProduct(profile: LabProfile, choice: FormatChoice): LabProduct | undefined {
  return choice.formatId === CUSTOM_FORMAT_ID ? undefined : getProduct(profile, choice.productId);
}

/** Spread size in mm of a project; throws if the profile does not contain its format. */
export function chosenSizeMm(profile: LabProfile, choice: FormatChoice): { width: Mm; height: Mm } {
  const format = chosenFormat(profile, choice);
  if (!format)
    throw new Error(`Format "${choice.formatId}" of product "${choice.productId}" not in "${profile.id}"`);
  return { width: format.spreadMm[0], height: format.spreadMm[1] };
}

/** Spread size in mm for a product format; throws if the profile does not contain it. */
export function spreadSizeMm(
  profile: LabProfile,
  productId: string,
  formatId: string,
): { width: Mm; height: Mm } {
  const format = getFormat(profile, productId, formatId);
  if (!format)
    throw new Error(`Format "${formatId}" of product "${productId}" not in profile "${profile.id}"`);
  return { width: format.spreadMm[0], height: format.spreadMm[1] };
}

export function isSpreadCountInRange(product: LabProduct, count: number): boolean {
  return count >= product.spreads.min && count <= product.spreads.max;
}

// ---------------------------------------------------------------------------------------------
// Validation (no schema library: the profile format is small and fixed).

type Path = (string | number)[];

class Checker {
  readonly errors: string[] = [];

  private fail(path: Path, message: string): void {
    const where = path.reduce<string>(
      (acc, part) => (typeof part === 'number' ? `${acc}[${part}]` : acc ? `${acc}.${part}` : part),
      '',
    );
    this.errors.push(`${where || '(root)'}: ${message}`);
  }

  object(value: unknown, path: Path): Record<string, unknown> | undefined {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
    this.fail(path, 'expected an object');
    return undefined;
  }

  array(value: unknown, path: Path, nonEmpty = false): unknown[] | undefined {
    if (!Array.isArray(value)) {
      this.fail(path, 'expected an array');
      return undefined;
    }
    if (nonEmpty && value.length === 0) this.fail(path, 'must not be empty');
    return value;
  }

  string(value: unknown, path: Path): void {
    if (typeof value !== 'string' || value.trim() === '') this.fail(path, 'expected a non-empty string');
  }

  positive(value: unknown, path: Path, integer = false): void {
    const ok = typeof value === 'number' && Number.isFinite(value) && value > 0;
    if (!ok || (integer && !Number.isInteger(value))) {
      this.fail(path, `expected a positive ${integer ? 'integer' : 'number'}`);
    }
  }

  nonNegative(value: unknown, path: Path): void {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      this.fail(path, 'expected a number ≥ 0');
    }
  }

  oneOf(value: unknown, options: readonly string[], path: Path): void {
    if (typeof value !== 'string' || !options.includes(value)) {
      this.fail(path, `expected one of ${options.join(', ')}`);
    }
  }

  pair(value: unknown, path: Path, integer: boolean): void {
    const arr = this.array(value, path);
    if (!arr) return;
    if (arr.length !== 2) this.fail(path, 'expected [width, height]');
    arr.slice(0, 2).forEach((v, i) => this.positive(v, [...path, i], integer));
  }

  custom(path: Path, message: string): void {
    this.fail(path, message);
  }
}

const BINDINGS = ['magazine', 'layflat'] as const;
/** Allowed difference between spreadPx and spreadMm at the profile DPI. */
const PX_TOLERANCE = 2;

export function validateLabProfile(raw: unknown): ValidationResult<LabProfile> {
  const c = new Checker();
  const root = c.object(raw, []);
  if (!root) return { ok: false, errors: c.errors };

  c.string(root['id'], ['id']);
  c.string(root['lab'], ['lab']);
  c.positive(root['dpi'], ['dpi']);
  if (root['carousel'] !== undefined && typeof root['carousel'] !== 'boolean')
    c.custom(['carousel'], 'expected true or false');
  if (root['units'] !== 'mm') c.custom(['units'], 'expected "mm"');

  const defaults = c.object(root['defaults'], ['defaults']);
  if (defaults) {
    c.nonNegative(defaults['marginMm'], ['defaults', 'marginMm']);
    c.nonNegative(defaults['safeZoneMm'], ['defaults', 'safeZoneMm']);
    const gutter = c.object(defaults['gutterZoneMm'], ['defaults', 'gutterZoneMm']);
    if (gutter) for (const b of BINDINGS) c.nonNegative(gutter[b], ['defaults', 'gutterZoneMm', b]);
  }

  const dpi = typeof root['dpi'] === 'number' ? root['dpi'] : undefined;
  const products = c.array(root['products'], ['products'], true) ?? [];
  const productIds = new Set<string>();

  products.forEach((rawProduct, pi) => {
    const pPath = ['products', pi];
    const product = c.object(rawProduct, pPath);
    if (!product) return;
    c.string(product['id'], [...pPath, 'id']);
    c.string(product['name'], [...pPath, 'name']);
    c.oneOf(product['binding'], BINDINGS, [...pPath, 'binding']);
    if (typeof product['id'] === 'string') {
      if (productIds.has(product['id']))
        c.custom([...pPath, 'id'], `duplicate product id "${product['id']}"`);
      productIds.add(product['id']);
    }

    const spreads = c.object(product['spreads'], [...pPath, 'spreads']);
    if (spreads) {
      c.positive(spreads['min'], [...pPath, 'spreads', 'min'], true);
      c.positive(spreads['max'], [...pPath, 'spreads', 'max'], true);
      if (typeof spreads['min'] === 'number' && typeof spreads['max'] === 'number') {
        if (spreads['min'] > spreads['max']) c.custom([...pPath, 'spreads'], 'min is greater than max');
      }
    }

    const papers = c.array(product['papers'], [...pPath, 'papers']) ?? [];
    papers.forEach((paper, i) => c.string(paper, [...pPath, 'papers', i]));

    const formats = c.array(product['formats'], [...pPath, 'formats'], true) ?? [];
    const formatIds = new Set<string>();
    formats.forEach((rawFormat, fi) => {
      const fPath = [...pPath, 'formats', fi];
      const format = c.object(rawFormat, fPath);
      if (!format) return;
      c.string(format['id'], [...fPath, 'id']);
      c.string(format['name'], [...fPath, 'name']);
      if (typeof format['id'] === 'string') {
        if (formatIds.has(format['id'])) c.custom([...fPath, 'id'], `duplicate format id "${format['id']}"`);
        formatIds.add(format['id']);
      }
      c.pair(format['spreadPx'], [...fPath, 'spreadPx'], true);
      c.pair(format['spreadMm'], [...fPath, 'spreadMm'], false);

      const px = format['spreadPx'];
      const mm = format['spreadMm'];
      if (dpi && Array.isArray(px) && Array.isArray(mm) && px.length === 2 && mm.length === 2) {
        for (const i of [0, 1]) {
          const expected = mmToPx(Number(mm[i]), dpi);
          if (Math.abs(Number(px[i]) - expected) > PX_TOLERANCE) {
            c.custom(
              [...fPath, 'spreadPx', i],
              `${String(px[i])} px does not match ${String(mm[i])} mm at ${dpi} DPI (${expected.toFixed(0)} px)`,
            );
          }
        }
      }
    });
  });

  return c.errors.length === 0 ? { ok: true, value: raw as LabProfile } : { ok: false, errors: c.errors };
}
