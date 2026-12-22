/**
 * Building a user's own lab profile (L3) from what the profile editor asks for: sizes in mm,
 * with pixel sizes derived from the DPI so they always agree. The result goes through the same
 * `validateLabProfile` as the built-in profiles.
 */
import { mmToPx, type Binding, type LabFormat, type LabProduct, type LabProfile } from './lab';

export interface FormatDraft {
  name: string;
  widthMm: number;
  heightMm: number;
}

export interface ProductDraft {
  name: string;
  binding: Binding;
  minSpreads: number;
  maxSpreads: number;
  formats: FormatDraft[];
}

export interface ProfileDraft {
  lab: string;
  dpi: number;
  marginMm: number;
  safeZoneMm: number;
  gutterZoneMm: number;
  products: ProductDraft[];
}

/** Lower-case id from a name: letters, digits and dashes. */
export function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

/** Ids of user profiles start with this, so they never replace a built-in profile by accident. */
export const USER_PROFILE_PREFIX = 'user-';

/** A unique id among `taken`, from `base`: base, base-2, base-3, … */
function unique(base: string, taken: Set<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

export function profileFromDraft(draft: ProfileDraft, id?: string): LabProfile {
  const productIds = new Set<string>();
  const products: LabProduct[] = draft.products.map((p) => {
    const formatIds = new Set<string>();
    const formats: LabFormat[] = p.formats.map((f) => ({
      id: unique(slug(f.name), formatIds),
      name: f.name.trim(),
      spreadMm: [f.widthMm, f.heightMm],
      spreadPx: [Math.round(mmToPx(f.widthMm, draft.dpi)), Math.round(mmToPx(f.heightMm, draft.dpi))],
    }));
    return {
      id: unique(slug(p.name), productIds),
      name: p.name.trim(),
      binding: p.binding,
      spreads: { min: p.minSpreads, max: p.maxSpreads },
      papers: [],
      formats,
    };
  });
  return {
    id: id ?? `${USER_PROFILE_PREFIX}${slug(draft.lab)}`,
    lab: draft.lab.trim(),
    source: 'Own profile',
    dpi: draft.dpi,
    units: 'mm',
    defaults: {
      marginMm: draft.marginMm,
      safeZoneMm: draft.safeZoneMm,
      gutterZoneMm: { magazine: draft.gutterZoneMm, layflat: 0 },
    },
    products,
  };
}

/** The editor's view of an existing profile, e.g. to start a new one from a built-in. */
export function draftFromProfile(profile: LabProfile): ProfileDraft {
  return {
    lab: profile.lab,
    dpi: profile.dpi,
    marginMm: profile.defaults.marginMm,
    safeZoneMm: profile.defaults.safeZoneMm,
    gutterZoneMm: profile.defaults.gutterZoneMm.magazine,
    products: profile.products.map((p) => ({
      name: p.name,
      binding: p.binding,
      minSpreads: p.spreads.min,
      maxSpreads: p.spreads.max,
      formats: p.formats.map((f) => ({ name: f.name, widthMm: f.spreadMm[0], heightMm: f.spreadMm[1] })),
    })),
  };
}

export const EMPTY_DRAFT: ProfileDraft = {
  lab: '',
  dpi: 300,
  marginMm: 10,
  safeZoneMm: 8,
  gutterZoneMm: 10,
  products: [
    {
      name: '',
      binding: 'magazine',
      minSpreads: 10,
      maxSpreads: 50,
      formats: [{ name: '', widthMm: 0, heightMm: 0 }],
    },
  ],
};

/** File name of a user profile in the profiles folder; only safe characters. */
export function profileFileName(id: string): string {
  return `${slug(id)}.json`;
}
