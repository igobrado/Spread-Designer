/** Editor guides (E6, architecture §8), in mm on the spread canvas. */
import { blankPage, photoZone, type Side } from './layout';
import { slideRects } from './carousel';
import type { ProjectSettings, RectMm } from './model';

export interface Guides {
  /** The cut edge: the whole canvas the lab prints. */
  trim: RectMm;
  /** Keep important content inside this rectangle. */
  safe: RectMm;
  /** Middle of the spread. */
  centreX: number;
  /** Fold zone either side of the middle; only for magazine binding. */
  gutter?: RectMm | undefined;
  /** The page that is not printed, on the first and last spread. */
  blank?: RectMm | undefined;
  /** Carousel: the slides the canvas is cut into, and the safe zone of each. */
  slides?: { rect: RectMm; safe: RectMm }[] | undefined;
}

export function guidesFor(
  canvas: { w: number; h: number },
  settings: Pick<ProjectSettings, 'safeZoneMm' | 'gutterZoneMm'>,
  side?: Side,
  slides?: number,
): Guides {
  const centreX = canvas.w / 2;
  return {
    trim: { x: 0, y: 0, w: canvas.w, h: canvas.h },
    safe: photoZone(canvas, side, settings.safeZoneMm, settings.gutterZoneMm),
    centreX,
    gutter:
      settings.gutterZoneMm > 0
        ? { x: centreX - settings.gutterZoneMm, y: 0, w: 2 * settings.gutterZoneMm, h: canvas.h }
        : undefined,
    blank: blankPage(canvas, side),
    slides:
      slides === undefined
        ? undefined
        : slideRects(canvas, slides).map((rect) => {
            const zone = photoZone(rect, undefined, settings.safeZoneMm, 0);
            return { rect, safe: { ...zone, x: rect.x + zone.x } };
          }),
  };
}
