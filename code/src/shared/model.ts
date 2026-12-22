/** Project data model (architecture §4). All lengths are millimetres. */
export type Mm = number;

export const CURRENT_SCHEMA_VERSION = 1;

export interface RectMm {
  x: Mm;
  y: Mm;
  w: Mm;
  h: Mm;
}

export interface Project {
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  id: string;
  name: string;
  client?: string;
  weddingDate?: string;
  lab: { profileId: string; productId: string; formatId: string; paper?: string };
  settings: ProjectSettings;
  photos: Photo[];
  /** Order in the array is the order in the album. */
  spreads: Spread[];
  savedLayouts: LayoutTemplate[];
}

export interface ProjectSettings {
  marginMm: Mm;
  gapMm: Mm;
  safeZoneMm: Mm;
  gutterZoneMm: Mm;
  /** CSS colour of the spread background. */
  background: string;
  photosPerSpread: { min: number; max: number };
}

export interface FaceBox {
  /** Normalised 0–1 relative to the oriented image. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Photo {
  id: string;
  path: string;
  size: number;
  mtime: number;
  quickHash: string;
  /** Dimensions after EXIF orientation. */
  widthPx: number;
  heightPx: number;
  takenAt?: string;
  camera?: string;
  rating?: 0 | 1 | 2 | 3 | 4 | 5;
  color?: string;
  hero?: boolean;
  faces: FaceBox[];
}

export type SpreadMode = 'grid' | 'free';

export interface Spread {
  id: string;
  background?: string;
  mode: SpreadMode;
  /** Source of truth for frame rectangles in 'grid' mode; absent in 'free' mode. */
  tree?: LayoutNode;
  frames: Frame[];
  texts: TextBox[];
}

export type LayoutNode =
  | { kind: 'split'; dir: 'row' | 'column'; ratios: number[]; children: LayoutNode[] }
  | { kind: 'cell'; frameId: string };

export interface FrameCrop {
  zoom: number;
  /** Centre of the visible area, normalised 0–1. */
  cx: number;
  cy: number;
  /** Degrees. */
  rotation: number;
}

export interface Frame {
  id: string;
  photoId?: string;
  rect: RectMm;
  crop: FrameCrop;
  filter?: 'bw' | 'sepia';
  z?: number;
  locked?: boolean;
}

export interface TextBox {
  id: string;
  rect: RectMm;
  text: string;
  fontFamily: string;
  fontSizePt: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  color: string;
  z?: number;
}

export interface LayoutTemplate {
  id: string;
  name: string;
  photoCount: number;
  tree: LayoutNode;
}
