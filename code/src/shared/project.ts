import { chosenFormat, CUSTOM_FORMAT_ID, getProduct, type LabProfile } from './lab';
import { CURRENT_SCHEMA_VERSION, type Project } from './model';

export const PROJECT_EXTENSION = 'sdalbum';

export interface NewProjectInput {
  name: string;
  client?: string;
  weddingDate?: string;
  profile: LabProfile;
  productId: string;
  formatId: string;
  paper?: string;
  /** Spread size when `formatId` is CUSTOM_FORMAT_ID. */
  customMm?: [number, number];
  /** Number of slides of an Instagram carousel; `formatId` is then one slide. */
  slides?: number;
}

/** Spacing between photos: SmartAlbums' "thin" gap is 8 pt ≈ 2.8 mm. */
export const DEFAULT_GAP_MM = 3;
export const DEFAULT_BACKGROUND = '#ffffff';
export const DEFAULT_PHOTOS_PER_SPREAD = { min: 1, max: 6 } as const;

export function createProject(input: NewProjectInput, id: string = crypto.randomUUID()): Project {
  const product = getProduct(input.profile, input.productId);
  if (!product) throw new Error(`Product "${input.productId}" not in profile "${input.profile.id}"`);
  if (!chosenFormat(input.profile, input)) {
    throw new Error(`Format "${input.formatId}" not in product "${input.productId}"`);
  }
  const { defaults } = input.profile;
  const name = input.name.trim();
  if (!name) throw new Error('Project name is required');

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    name,
    ...(input.client?.trim() ? { client: input.client.trim() } : {}),
    ...(input.weddingDate ? { weddingDate: input.weddingDate } : {}),
    lab: {
      profileId: input.profile.id,
      productId: input.productId,
      formatId: input.formatId,
      ...(input.paper ? { paper: input.paper } : {}),
      ...(input.formatId === CUSTOM_FORMAT_ID && input.customMm ? { customMm: input.customMm } : {}),
      ...(input.slides ? { slides: input.slides } : {}),
    },
    settings: {
      marginMm: defaults.marginMm,
      gapMm: DEFAULT_GAP_MM,
      safeZoneMm: defaults.safeZoneMm,
      gutterZoneMm: defaults.gutterZoneMm[product.binding],
      background: DEFAULT_BACKGROUND,
      photosPerSpread: { ...DEFAULT_PHOTOS_PER_SPREAD },
      // A carousel has no cover, so no half of its spread stays blank.
      ...(input.slides ? { firstSpreadFull: true, lastSpreadFull: true } : {}),
    },
    photos: [],
    spreads: input.slides ? [{ id: crypto.randomUUID(), mode: 'free', frames: [], texts: [] }] : [],
    savedLayouts: [],
  };
}

/** Suggested file name for a project, without characters that are invalid on Windows or macOS. */
export function projectFileName(name: string): string {
  const safe =
    name
      .replace(/[<>:"/\\|?*]/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'Untitled';
  return `${safe}.${PROJECT_EXTENSION}`;
}
