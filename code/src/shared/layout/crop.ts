/** Photo inside a cell (architecture §6.6–6.7): scale, centre on faces, effective DPI. */
import type { FaceBox, FrameCrop } from '../model';

/** Below this the print may look soft; the editor warns (E7). */
export const LOW_DPI = 200;

const MM_PER_INCH = 25.4;

/** Share of the photo's width or height a cell cuts off when the photo covers it. */
export function cropFraction(photoAspect: number, cellAspect: number): number {
  return 1 - Math.min(photoAspect, cellAspect) / Math.max(photoAspect, cellAspect);
}

interface PhotoSize {
  widthPx: number;
  heightPx: number;
}

/** Visible part of the photo, normalised 0–1, for a crop in a cell of the given aspect. */
export function visibleArea(
  photo: PhotoSize,
  cellAspect: number,
  crop: Pick<FrameCrop, 'zoom' | 'cx' | 'cy'>,
): { x: number; y: number; w: number; h: number } {
  const photoAspect = photo.widthPx / photo.heightPx;
  // At zoom 1 the photo just covers the cell: one side fits, the other is cut.
  const w = Math.min(1, cellAspect / photoAspect) / crop.zoom;
  const h = Math.min(1, photoAspect / cellAspect) / crop.zoom;
  return { x: crop.cx - w / 2, y: crop.cy - h / 2, w, h };
}

/** Centre of the faces' bounding box, or undefined without faces. */
function facesCentre(faces: readonly FaceBox[]): { x: number; y: number } | undefined {
  if (faces.length === 0) return undefined;
  const x1 = Math.min(...faces.map((f) => f.x));
  const y1 = Math.min(...faces.map((f) => f.y));
  const x2 = Math.max(...faces.map((f) => f.x + f.w));
  const y2 = Math.max(...faces.map((f) => f.y + f.h));
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
}

const clampCentre = (c: number, visible: number): number =>
  visible >= 1 ? 0.5 : Math.min(1 - visible / 2, Math.max(visible / 2, c));

/**
 * Crop that covers the cell: centred on the faces when there are any, otherwise on the middle,
 * and moved back inside the photo so no empty edge shows.
 */
export function cropForCell(
  photo: PhotoSize & { faces: readonly FaceBox[] },
  cellAspect: number,
  zoom = 1,
): FrameCrop {
  const centre = facesCentre(photo.faces) ?? { x: 0.5, y: 0.5 };
  const area = visibleArea(photo, cellAspect, { zoom, cx: 0.5, cy: 0.5 });
  return { zoom, cx: clampCentre(centre.x, area.w), cy: clampCentre(centre.y, area.h), rotation: 0 };
}

/**
 * Pixels per inch the photo will print at in a cell of `cellMm`, after `zoom` (E7):
 * the photo is scaled to cover the cell, so the tighter side decides.
 */
export function effectiveDpi(photo: PhotoSize, cellMm: { w: number; h: number }, zoom = 1): number {
  const mmPerPx = Math.max(cellMm.w / photo.widthPx, cellMm.h / photo.heightPx) * zoom;
  return MM_PER_INCH / mmPerPx;
}
