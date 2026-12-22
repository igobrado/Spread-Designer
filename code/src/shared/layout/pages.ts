/**
 * The album's first and last spread have one printed page: the first starts on the right page and
 * the last ends on the left one. The other half lies against the cover and stays blank.
 */
import type { RectMm } from '../model';

export type Side = 'left' | 'right';

/** The only printed page of the spread at `index`, or undefined when both pages are printed. */
export function printedSide(index: number, count: number): Side | undefined {
  if (index === 0) return 'right';
  return index === count - 1 ? 'left' : undefined;
}

/**
 * The canvas, or only its page on `side`, less the margin; a page also keeps at least the fold
 * zone free at its inner edge.
 */
export function photoZone(
  canvas: { w: number; h: number },
  side: Side | undefined,
  margin: number,
  fold: number,
): RectMm {
  const y = margin;
  const h = canvas.h - 2 * margin;
  if (!side) return { x: margin, y, w: canvas.w - 2 * margin, h };
  const inner = Math.max(margin, fold);
  const half = canvas.w / 2;
  return { x: side === 'left' ? margin : half + inner, y, w: half - margin - inner, h };
}

/** The half of the canvas that stays blank. */
export function blankPage(canvas: { w: number; h: number }, side: Side | undefined): RectMm | undefined {
  if (!side) return undefined;
  const half = canvas.w / 2;
  return { x: side === 'left' ? half : 0, y: 0, w: half, h: canvas.h };
}
