/**
 * How a frame looks beyond its crop: black and white (E12), border and rounded corners (T5).
 * The editor and the export both draw from `drawnLook`, so the print matches the screen.
 */
import type { Frame, Mm } from './model';

export const MAX_BORDER_MM: Mm = 10;
export const MAX_RADIUS_MM: Mm = 50;
export const DEFAULT_BORDER_COLOR = '#000000';

/** Weights of CSS `grayscale(1)` for sRGB values; the export uses them so both greys are the same. */
export const GREY_WEIGHTS = [0.2126, 0.7152, 0.0722] as const;

export const greyOf = (r: number, g: number, b: number): number =>
  Math.round(GREY_WEIGHTS[0] * r + GREY_WEIGHTS[1] * g + GREY_WEIGHTS[2] * b);

export type FrameLook = Pick<Frame, 'filter' | 'border' | 'radiusMm'>;

/** The look as it is drawn: never more than the frame has room for, and with a safe colour. */
export interface DrawnLook {
  bw: boolean;
  /** Inside the frame's edge, so the frame keeps its size and gaps. 0 for none. */
  borderMm: Mm;
  borderColor: string;
  /** Outer corner radius. */
  radiusMm: Mm;
}

export function drawnLook(frame: Pick<Frame, 'rect'> & FrameLook): DrawnLook {
  const half = Math.min(frame.rect.w, frame.rect.h) / 2;
  const fit = (v: number | undefined): number => Math.max(0, Math.min(v ?? 0, half));
  const color = frame.border?.color ?? DEFAULT_BORDER_COLOR;
  return {
    bw: frame.filter === 'bw',
    borderMm: fit(frame.border?.widthMm),
    borderColor: /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_BORDER_COLOR,
    radiusMm: fit(frame.radiusMm),
  };
}

/** Only the look's own fields, for giving one frame's look to another. */
export function lookOf(frame: FrameLook): FrameLook {
  const { filter, border, radiusMm } = frame;
  return {
    ...(filter ? { filter } : {}),
    ...(border ? { border } : {}),
    ...(radiusMm ? { radiusMm } : {}),
  };
}

/** `frame` with exactly the look of `look`; what `look` lacks is taken off. */
export function withLook(frame: Frame, look: FrameLook): Frame {
  const { filter: _f, border: _b, radiusMm: _r, ...rest } = frame;
  return { ...rest, ...lookOf(look) };
}

export interface LookChange {
  bw?: boolean;
  borderMm?: Mm;
  borderColor?: string;
  radiusMm?: Mm;
}
