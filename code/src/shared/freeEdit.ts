/**
 * Free mode (E5, architecture §4): frames anywhere, layered and lockable, with snapping to other
 * frames, the middle of the spread and the safe zone. Pure functions, one undo step each.
 */
import type { Guides } from './guides';
import { clampCrop, cropForCell, MIN_CELL_MM, type SpreadCandidate } from './layout';
import type { Frame, Project, RectMm, Spread } from './model';
import { applyCandidate, photoMap, withSpread } from './spreadEdit';

/** A moving edge or centre snaps to a line closer than this. */
export const SNAP_MM = 2;

/** Switches to free mode: the tree goes, every frame stays exactly where it is. */
export function toFreeMode(project: Project, spreadId: string): Project {
  return withSpread(project, spreadId, (spread) => {
    if (spread.mode === 'free') return spread;
    const { tree: _, ...rest } = spread;
    return { ...rest, mode: 'free' };
  });
}

/** Switches to grid mode with a new auto layout of the spread's photos; layers and locks go. */
export function toGridMode(
  project: Project,
  spreadId: string,
  candidate: SpreadCandidate | undefined,
  newId?: () => string,
): Project {
  const gridded = withSpread(project, spreadId, (spread) => {
    if (spread.mode === 'grid') return spread;
    const frames = spread.frames.flatMap((f) => {
      if (!f.photoId) return [];
      const { z: _z, locked: _locked, ...rest } = f;
      return [rest];
    });
    return { ...spread, mode: 'grid', frames };
  });
  if (gridded === project) return project;
  if (!candidate) return withSpread(gridded, spreadId, ({ tree: _, ...s }) => ({ ...s, frames: [] }));
  return applyCandidate(gridded, spreadId, candidate, newId);
}

function frameOf(spread: Spread, frameId: string): Frame | undefined {
  return spread.frames.find((f) => f.id === frameId);
}

/** Moves or resizes a free frame; locked frames stay put. The crop is kept and still covers. */
export function setFrameRect(project: Project, spreadId: string, frameId: string, rect: RectMm): Project {
  const photos = photoMap(project);
  return withSpread(project, spreadId, (spread) => {
    const frame = frameOf(spread, frameId);
    if (spread.mode !== 'free' || !frame || frame.locked) return spread;
    const next = { ...rect, w: Math.max(MIN_CELL_MM, rect.w), h: Math.max(MIN_CELL_MM, rect.h) };
    const r = frame.rect;
    if (next.x === r.x && next.y === r.y && next.w === r.w && next.h === r.h) return spread;
    const photo = frame.photoId ? photos.get(frame.photoId) : undefined;
    return {
      ...spread,
      frames: spread.frames.map((f) =>
        f.id === frameId ? { ...f, rect: next, crop: photo ? clampCrop(photo, next, f.crop) : f.crop } : f,
      ),
    };
  });
}

/** Frames bottom to top: by `z`, then by their order in the list. */
export function stackOrder(frames: readonly Frame[]): Frame[] {
  return frames
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (a.f.z ?? 0) - (b.f.z ?? 0) || a.i - b.i)
    .map(({ f }) => f);
}

/** Moves a frame one layer up (`+1`) or down (`-1`) among the overlapping frames' stack. */
export function moveLayer(project: Project, spreadId: string, frameId: string, delta: 1 | -1): Project {
  return withSpread(project, spreadId, (spread) => {
    if (spread.mode !== 'free') return spread;
    const order = stackOrder(spread.frames);
    const i = order.findIndex((f) => f.id === frameId);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= order.length) return spread;
    [order[i], order[j]] = [order[j] as Frame, order[i] as Frame];
    const z = new Map(order.map((f, k) => [f.id, k]));
    return { ...spread, frames: spread.frames.map((f) => ({ ...f, z: z.get(f.id) ?? 0 })) };
  });
}

export function setLocked(project: Project, spreadId: string, frameId: string, locked: boolean): Project {
  return withSpread(project, spreadId, (spread) => {
    const frame = frameOf(spread, frameId);
    if (!frame || Boolean(frame.locked) === locked) return spread;
    return {
      ...spread,
      frames: spread.frames.map((f) => {
        if (f.id !== frameId) return f;
        if (locked) return { ...f, locked: true };
        const { locked: _, ...rest } = f;
        return rest;
      }),
    };
  });
}

/**
 * Adds a photo to a free spread as a new top frame centred at `at` (mm): half the safe zone's
 * height, in the photo's shape, kept inside the safe zone. With `fill` it covers that rectangle.
 */
export function addFreeFrame(
  project: Project,
  spreadId: string,
  photoId: string,
  at: { x: number; y: number },
  safe: RectMm,
  newId: () => string = () => crypto.randomUUID(),
  fill?: RectMm,
): Project {
  const photo = photoMap(project).get(photoId);
  if (!photo) return project;
  return withSpread(project, spreadId, (spread) => {
    if (spread.mode !== 'free' || spread.frames.some((f) => f.photoId === photoId)) return spread;
    const aspect = photo.widthPx / photo.heightPx;
    let h = safe.h / 2;
    let w = h * aspect;
    if (w > safe.w / 2) {
      w = safe.w / 2;
      h = w / aspect;
    }
    const x = Math.min(Math.max(at.x - w / 2, safe.x), safe.x + safe.w - w);
    const y = Math.min(Math.max(at.y - h / 2, safe.y), safe.y + safe.h - h);
    const top = Math.max(0, ...spread.frames.map((f) => f.z ?? 0));
    const frame: Frame = {
      id: newId(),
      photoId,
      rect: fill ? { ...fill } : { x, y, w, h },
      crop: cropForCell(photo, fill ? fill.w / fill.h : w / h),
      z: spread.frames.length ? top + 1 : 0,
    };
    return { ...spread, frames: [...spread.frames, frame] };
  });
}

export interface SnapLines {
  x: number[];
  y: number[];
}

/** Lines a frame snaps to: the other frames' edges, the middle and the edges of the spread (or of every slide), and the safe zone. */
export function snapLines(spread: Spread, frameId: string, guides: Guides): SnapLines {
  const others = spread.frames.filter((f) => f.id !== frameId).map((f) => f.rect);
  const { safe, trim } = guides;
  const middle = guides.slides
    ? guides.slides.flatMap((s) => [s.rect.x, s.rect.x + s.rect.w / 2, s.safe.x, s.safe.x + s.safe.w])
    : [guides.centreX, safe.x, safe.x + safe.w];
  return {
    x: [...others.flatMap((r) => [r.x, r.x + r.w]), ...middle, trim.x, trim.x + trim.w],
    y: [
      ...others.flatMap((r) => [r.y, r.y + r.h]),
      trim.y + trim.h / 2,
      safe.y,
      safe.y + safe.h,
      trim.y,
      trim.y + trim.h,
    ],
  };
}

/** Nearest line to any of `points`, as the shift that puts that point on it, within `threshold`. */
function nearest(
  points: number[],
  lines: number[],
  threshold: number,
): { shift: number; line: number } | undefined {
  let best: { shift: number; line: number } | undefined;
  for (const p of points) {
    for (const line of lines) {
      const shift = line - p;
      if (Math.abs(shift) <= threshold && (!best || Math.abs(shift) < Math.abs(best.shift)))
        best = { shift, line };
    }
  }
  return best;
}

export interface Snapped {
  rect: RectMm;
  /** Lines the rectangle snapped to, to draw while dragging. */
  x?: number | undefined;
  y?: number | undefined;
}

/** A moved frame: its left, centre or right (and top, middle or bottom) snaps to the nearest line. */
export function snapMove(rect: RectMm, lines: SnapLines, threshold = SNAP_MM): Snapped {
  const sx = nearest([rect.x, rect.x + rect.w / 2, rect.x + rect.w], lines.x, threshold);
  const sy = nearest([rect.y, rect.y + rect.h / 2, rect.y + rect.h], lines.y, threshold);
  return {
    rect: { ...rect, x: rect.x + (sx?.shift ?? 0), y: rect.y + (sy?.shift ?? 0) },
    x: sx?.line,
    y: sy?.line,
  };
}

/** Resize handle: which edges it moves, e.g. 'nw' = top and left. */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/**
 * The frame `start` resized by dragging `handle` by (dx, dy) mm, no side shorter than
 * MIN_CELL_MM; only the moving edges snap.
 */
export function resizeRect(
  start: RectMm,
  handle: Handle,
  dx: number,
  dy: number,
  lines: SnapLines,
  threshold = SNAP_MM,
): Snapped {
  let left = start.x;
  let right = start.x + start.w;
  let top = start.y;
  let bottom = start.y + start.h;
  let x: number | undefined;
  let y: number | undefined;
  const snap = (value: number, axis: number[]): { value: number; line?: number } => {
    const s = nearest([value], axis, threshold);
    return s ? { value: s.line, line: s.line } : { value };
  };
  if (handle.includes('w')) {
    const s = snap(left + dx, lines.x);
    left = Math.min(s.value, right - MIN_CELL_MM);
    x = s.line;
  }
  if (handle.includes('e')) {
    const s = snap(right + dx, lines.x);
    right = Math.max(s.value, left + MIN_CELL_MM);
    x = s.line;
  }
  if (handle.includes('n')) {
    const s = snap(top + dy, lines.y);
    top = Math.min(s.value, bottom - MIN_CELL_MM);
    y = s.line;
  }
  if (handle.includes('s')) {
    const s = snap(bottom + dy, lines.y);
    bottom = Math.max(s.value, top + MIN_CELL_MM);
    y = s.line;
  }
  return { rect: { x: left, y: top, w: right - left, h: bottom - top }, x, y };
}
