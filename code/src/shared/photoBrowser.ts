/** Pure logic behind the photo strip (P4–P6): usage counts, sorting, clock offsets, filters and marks. */
import { COLOR_LABELS, type ColorLabel, type Photo, type Project, type Rating } from './model';

export type PhotoSort = 'time' | 'name';
export type Orientation = 'any' | 'portrait' | 'landscape';

/** Which photos to show by whether the album already uses them. */
export type UsageFilter = 'all' | 'unused' | 'used';

export interface PhotoFilter {
  /** Minimum star rating; 0 shows every photo. */
  minRating: Rating;
  /** Only photos with this label; undefined shows every photo. */
  color?: ColorLabel | undefined;
  usage: UsageFilter;
  orientation: Orientation;
}

export const NO_FILTER: PhotoFilter = { minRating: 0, usage: 'all', orientation: 'any' };

/** Number of frames that show each photo, over all spreads. */
export function photoUsage(project: Pick<Project, 'spreads'>): Map<string, number> {
  const usage = new Map<string, number>();
  for (const spread of project.spreads) {
    for (const frame of spread.frames) {
      if (frame.photoId) usage.set(frame.photoId, (usage.get(frame.photoId) ?? 0) + 1);
    }
  }
  return usage;
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Capture time in ms with the camera's clock offset applied; undefined without EXIF time. */
export function effectiveTime(photo: Photo, offsetsSec: Record<string, number> = {}): number | undefined {
  if (!photo.takenAt) return undefined;
  // takenAt is local camera time without a zone; reading it as UTC keeps the order stable everywhere.
  const ms = Date.parse(`${photo.takenAt}Z`);
  if (Number.isNaN(ms)) return undefined;
  return ms + (offsetsSec[photo.camera ?? ''] ?? 0) * 1000;
}

/**
 * Sorted copy of `photos`. By time: photos without a capture time go last; ties are broken by
 * file name, so the order never depends on import order.
 */
export function sortPhotos(
  photos: readonly Photo[],
  sort: PhotoSort,
  offsetsSec: Record<string, number> = {},
): Photo[] {
  // Keys are computed once per photo, not per comparison: this runs on every change of 2000 photos.
  const keyed = photos.map((photo) => ({
    photo,
    name: fileName(photo.path),
    time: sort === 'time' ? effectiveTime(photo, offsetsSec) : undefined,
  }));
  keyed.sort((a, b) => {
    if (a.time === undefined || b.time === undefined) {
      if (a.time !== b.time) return a.time === undefined ? 1 : -1;
    } else if (a.time !== b.time) {
      return a.time - b.time;
    }
    return collator.compare(a.name, b.name);
  });
  return keyed.map((k) => k.photo);
}

/** All conditions of the filter apply together. Square photos match only `orientation: 'any'`. */
export function filterPhotos(
  photos: readonly Photo[],
  filter: PhotoFilter,
  usage: ReadonlyMap<string, number>,
): Photo[] {
  return photos.filter(
    (p) =>
      (p.rating ?? 0) >= filter.minRating &&
      (filter.color === undefined || p.color === filter.color) &&
      (filter.usage === 'all' || (filter.usage === 'used') === Boolean(usage.get(p.id))) &&
      (filter.orientation === 'any' ||
        (filter.orientation === 'portrait' ? p.heightPx > p.widthPx : p.widthPx > p.heightPx)),
  );
}

export function isFiltered(filter: PhotoFilter): boolean {
  return (
    filter.minRating > 0 ||
    filter.color !== undefined ||
    filter.usage !== 'all' ||
    filter.orientation !== 'any'
  );
}

export interface CameraGroup {
  /** `Photo.camera`, or '' for photos without camera data. */
  camera: string;
  count: number;
}

/** Cameras in the project, most photos first. */
export function cameraGroups(photos: readonly Photo[]): CameraGroup[] {
  const counts = new Map<string, number>();
  for (const p of photos) counts.set(p.camera ?? '', (counts.get(p.camera ?? '') ?? 0) + 1);
  return [...counts]
    .map(([camera, count]) => ({ camera, count }))
    .sort((a, b) => b.count - a.count || collator.compare(a.camera, b.camera));
}

/** `+h:mm:ss` / `-h:mm:ss`; zero is `0:00:00`. */
export function formatOffset(seconds: number): string {
  const sign = seconds < 0 ? '-' : seconds > 0 ? '+' : '';
  const abs = Math.abs(Math.round(seconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  return `${sign}${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Parses `[+|-]h:mm[:ss]` (minutes and seconds below 60); undefined when the text is not valid. */
export function parseOffset(text: string): number | undefined {
  const match = /^\s*([+-]?)(\d{1,3}):([0-5]?\d)(?::([0-5]?\d))?\s*$/.exec(text);
  if (!match) return undefined;
  const [, sign, h, m, s] = match;
  const total = Number(h) * 3600 + Number(m) * 60 + Number(s ?? 0);
  return sign === '-' ? -total : total;
}

/** Offsets with zero entries removed, so unchanged cameras leave no trace in the file. */
export function withCameraOffset(
  offsets: Record<string, number> | undefined,
  camera: string,
  seconds: number,
): Record<string, number> {
  const rest = Object.entries(offsets ?? {}).filter(([key]) => key !== camera);
  return Object.fromEntries(seconds === 0 ? rest : [...rest, [camera, seconds]]);
}

/** Stores camera clock offsets; returns the same project when they did not change. */
export function setCameraOffsets(project: Project, changes: Record<string, number>): Project {
  const current = project.settings.cameraOffsetsSec ?? {};
  let next = current;
  for (const [camera, seconds] of Object.entries(changes)) next = withCameraOffset(next, camera, seconds);
  const same =
    Object.keys(next).length === Object.keys(current).length &&
    Object.entries(next).every(([camera, seconds]) => current[camera] === seconds);
  if (same) return project;
  const { cameraOffsetsSec: _old, ...settings } = project.settings;
  return {
    ...project,
    settings: Object.keys(next).length ? { ...settings, cameraOffsetsSec: next } : settings,
  };
}

export type PhotoMark =
  { kind: 'rating'; value: Rating } | { kind: 'color'; value: ColorLabel } | { kind: 'hero' };

/** Keys from the action registry: 0–5 rating, 6–9 colour label, H hero (see `photo.*` actions). */
export function markForKey(key: string): PhotoMark | undefined {
  if (/^[0-5]$/.test(key)) return { kind: 'rating', value: Number(key) as Rating };
  if (/^[6-9]$/.test(key)) return { kind: 'color', value: COLOR_LABELS[Number(key) - 6] as ColorLabel };
  if (key === 'h' || key === 'H') return { kind: 'hero' };
  return undefined;
}

/**
 * Applies a mark to the given photos. Colour and hero toggle: when every photo already has it,
 * it is removed, otherwise it is set on all of them. Returns the same project when nothing changed.
 */
export function markPhotos(project: Project, ids: ReadonlySet<string>, mark: PhotoMark): Project {
  const targets = project.photos.filter((p) => ids.has(p.id));
  if (!targets.length) return project;

  let apply: (p: Photo) => Photo;
  switch (mark.kind) {
    case 'rating':
      apply = ({ rating: _old, ...rest }) => (mark.value ? { ...rest, rating: mark.value } : rest);
      break;
    case 'color': {
      const remove = targets.every((p) => p.color === mark.value);
      apply = ({ color: _old, ...rest }) => (remove ? rest : { ...rest, color: mark.value });
      break;
    }
    case 'hero': {
      const remove = targets.every((p) => p.hero);
      apply = ({ hero: _old, ...rest }) => (remove ? rest : { ...rest, hero: true });
      break;
    }
  }

  let changed = false;
  const photos = project.photos.map((p) => {
    if (!ids.has(p.id)) return p;
    const next = apply(p);
    if (next.rating === p.rating && next.color === p.color && next.hero === p.hero) return p;
    changed = true;
    return next;
  });
  return changed ? { ...project, photos } : project;
}

/** Photo ids from `anchor` to `target` inclusive, in the order shown. */
export function rangeIds(order: readonly Photo[], anchor: string, target: string): string[] {
  const a = order.findIndex((p) => p.id === anchor);
  const b = order.findIndex((p) => p.id === target);
  if (a < 0 || b < 0) return [target];
  const [from, to] = a < b ? [a, b] : [b, a];
  return order.slice(from, to + 1).map((p) => p.id);
}
