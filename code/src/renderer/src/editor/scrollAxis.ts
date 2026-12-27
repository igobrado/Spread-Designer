export type Axis = 'x' | 'y';

/** The other axis must be this many times stronger to take over in the middle of a gesture. */
const TURN = 2;

/**
 * The one axis a scroll moves along, so a slightly slanted swipe never drifts. `current` is the axis
 * of the gesture so far, undefined when a new one starts.
 */
export function scrollAxis(current: Axis | undefined, dx: number, dy: number): Axis {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (current === 'x') return y > x * TURN ? 'y' : 'x';
  if (current === 'y') return x > y * TURN ? 'x' : 'y';
  return y > x ? 'y' : 'x';
}

/**
 * Keeps a spread `size` px long within a view `host` px long: all of it stays in view when it fits,
 * otherwise its edge goes at most `pad` px past the edge of the view.
 */
export function keepInView(at: number, size: number, host: number, pad: number): number {
  const slack = host - size;
  return slack >= 0 ? Math.min(slack, Math.max(0, at)) : Math.min(pad, Math.max(slack - pad, at));
}
