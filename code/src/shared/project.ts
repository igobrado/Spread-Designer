import { getProduct, type LabProfile } from './lab';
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
}

/** Spacing between photos: SmartAlbums' "thin" gap is 8 pt ≈ 2.8 mm. */
export const DEFAULT_GAP_MM = 3;
export const DEFAULT_BACKGROUND = '#ffffff';
export const DEFAULT_PHOTOS_PER_SPREAD = { min: 1, max: 6 } as const;

export function createProject(input: NewProjectInput, id: string = crypto.randomUUID()): Project {
  const product = getProduct(input.profile, input.productId);
  if (!product) throw new Error(`Product "${input.productId}" not in profile "${input.profile.id}"`);
  if (!product.formats.some((f) => f.id === input.formatId)) {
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
    },
    settings: {
      marginMm: defaults.marginMm,
      gapMm: DEFAULT_GAP_MM,
      safeZoneMm: defaults.safeZoneMm,
      gutterZoneMm: defaults.gutterZoneMm[product.binding],
      background: DEFAULT_BACKGROUND,
      photosPerSpread: { ...DEFAULT_PHOTOS_PER_SPREAD },
    },
    photos: [],
    spreads: [],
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
