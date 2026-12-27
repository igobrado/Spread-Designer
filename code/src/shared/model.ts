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
  lab: {
    profileId: string;
    productId: string;
    /** A format of the product, or CUSTOM_FORMAT_ID with the size in `customMm`. */
    formatId: string;
    paper?: string;
    /** Own size of the whole spread with bleed: width and height. */
    customMm?: [Mm, Mm];
    /** Instagram carousel: the format is one slide, and the only spread is this many side by side. */
    slides?: number;
  };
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
  /** Clock correction per camera in seconds, keyed by `Photo.camera` ('' for photos without one) (P5). */
  cameraOffsetsSec?: Record<string, number>;
  /** The first or last spread prints both pages instead of one. */
  firstSpreadFull?: boolean;
  lastSpreadFull?: boolean;
}

export interface FaceBox {
  /** Normalised 0–1 relative to the oriented image. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Rating = 0 | 1 | 2 | 3 | 4 | 5;

/** Colour labels, set with keys 6–9 as in Lightroom. */
export const COLOR_LABELS = ['red', 'yellow', 'green', 'blue'] as const;
export type ColorLabel = (typeof COLOR_LABELS)[number];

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
  rating?: Rating;
  color?: ColorLabel;
  /** Hero photo (A3): auto-design gives it a whole page or spread. */
  hero?: boolean;
  faces: FaceBox[];
}

export type SpreadMode = 'grid' | 'free';

/**
 * True: the grid fills the whole printed area and its photos are cropped to fit. 'first'/'last':
 * only that child of the tree's root (which then has two) does, over its share of the paper; the
 * other keeps whole photos inside the margin.
 */
export type ToEdge = boolean | 'first' | 'last';

export interface Spread {
  id: string;
  background?: string;
  mode: SpreadMode;
  /** Source of truth for frame rectangles in 'grid' mode; absent in 'free' mode. */
  tree?: LayoutNode;
  /** Which photos of a grid reach the page edge; none when absent. */
  toEdge?: ToEdge;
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
  /** Drawn inside the frame's edge. */
  border?: { widthMm: Mm; color: string };
  /** Rounded corners. */
  radiusMm?: Mm;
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
  /** Absent in layouts saved before spreads could mix both: they follow the spread. */
  toEdge?: ToEdge;
}
