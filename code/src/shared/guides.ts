/** Editor guides (E6, architecture §8), in mm on the spread canvas. */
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
}

export function guidesFor(
  canvas: { w: number; h: number },
  settings: Pick<ProjectSettings, 'safeZoneMm' | 'gutterZoneMm'>,
): Guides {
  const s = settings.safeZoneMm;
  const centreX = canvas.w / 2;
  return {
    trim: { x: 0, y: 0, w: canvas.w, h: canvas.h },
    safe: { x: s, y: s, w: canvas.w - 2 * s, h: canvas.h - 2 * s },
    centreX,
    gutter:
      settings.gutterZoneMm > 0
        ? { x: centreX - settings.gutterZoneMm, y: 0, w: 2 * settings.gutterZoneMm, h: canvas.h }
        : undefined,
  };
}
