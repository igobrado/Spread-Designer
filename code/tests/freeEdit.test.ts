import { describe, expect, it } from 'vitest';
import {
  addFreeFrame,
  moveLayer,
  resizeRect,
  setFrameRect,
  setLocked,
  snapLines,
  snapMove,
  SNAP_MM,
  stackOrder,
  toFreeMode,
  toGridMode,
} from '@shared/freeEdit';
import { guidesFor } from '@shared/guides';
import { layoutSpread, MIN_CELL_MM } from '@shared/layout';
import type { Photo, Project, Spread } from '@shared/model';
import { createProject } from '@shared/project';
import {
  applyCandidate,
  gridContext,
  gridPhotos,
  removeFrame,
  spreadPhotos,
  swapFrames,
} from '@shared/spreadEdit';
import { fraveroProfile } from './helpers';

const canvas = { w: 574, h: 216 };

const photo = (i: number): Photo => ({
  id: `p${i}`,
  path: `/s/${i}.jpg`,
  size: 1,
  mtime: 0,
  quickHash: 'a'.repeat(40),
  widthPx: i % 2 ? 4000 : 6000,
  heightPx: i % 2 ? 6000 : 4000,
  takenAt: `2026-06-20T12:00:0${i}`,
  faces: [],
});

let n = 0;
const newId = (): string => `f${n++}`;

function gridProject(onSpread: number): Project {
  const base = createProject(
    { name: 'T', profile: fraveroProfile(), productId: 'soft-book', formatId: '30x20' },
    'id',
  );
  let p: Project = {
    ...base,
    photos: Array.from({ length: 6 }, (_, i) => photo(i)),
    spreads: [{ id: 's', mode: 'grid', frames: [], texts: [] }],
  };
  const ctx = gridContext(p, canvas, 's');
  for (let i = 0; i < onSpread; i++) {
    const photos = gridPhotos(p, 's', `p${i}`)!;
    p = applyCandidate(
      p,
      's',
      layoutSpread(photos, ctx.zone, { gapMm: ctx.gapMm, gutterZoneMm: ctx.gutterZoneMm })[0]!,
      newId,
    );
  }
  return p;
}

const spreadOf = (p: Project): Spread => p.spreads[0]!;
const guides = guidesFor(canvas, { safeZoneMm: 8, gutterZoneMm: 10 });

describe('free mode (E5)', () => {
  it('switching to free mode moves no frame, and back to grid lays the photos out again', () => {
    const grid = gridProject(3);
    const free = toFreeMode(grid, 's');
    expect(spreadOf(free).mode).toBe('free');
    expect(spreadOf(free).tree).toBeUndefined();
    expect(spreadOf(free).frames).toEqual(spreadOf(grid).frames);

    const moved = setLocked(
      setFrameRect(free, 's', spreadOf(free).frames[0]!.id, { x: 50, y: 40, w: 100, h: 80 }),
      's',
      spreadOf(free).frames[1]!.id,
      true,
    );
    const ctx = gridContext(moved, canvas, 's');
    const candidate = layoutSpread(spreadPhotos(moved, 's')!, ctx.zone, {
      gapMm: ctx.gapMm,
      gutterZoneMm: ctx.gutterZoneMm,
    })[0];
    const back = toGridMode(moved, 's', candidate);
    expect(spreadOf(back).mode).toBe('grid');
    expect(spreadOf(back).tree).toBeDefined();
    expect(spreadOf(back).frames).toHaveLength(3);
    expect(spreadOf(back).frames.every((f) => f.locked === undefined && f.z === undefined)).toBe(true);
  });

  it('a locked frame can be neither moved, resized, swapped nor deleted', () => {
    let p = toFreeMode(gridProject(2), 's');
    const [a, b] = spreadOf(p).frames;
    p = setLocked(p, 's', a!.id, true);
    expect(setFrameRect(p, 's', a!.id, { x: 0, y: 0, w: 50, h: 50 })).toBe(p);
    expect(removeFrame(p, 's', a!.id, gridContext(p, canvas, 's'))).toBe(p);
    expect(swapFrames(p, 's', a!.id, b!.id, gridContext(p, canvas, 's'))).toBe(p);
    p = setLocked(p, 's', a!.id, false);
    expect(spreadOf(removeFrame(p, 's', a!.id, gridContext(p, canvas, 's'))).frames).toHaveLength(1);
  });

  it('moves frames one layer up and down', () => {
    let p = toFreeMode(gridProject(3), 's');
    const ids = spreadOf(p).frames.map((f) => f.id);
    p = moveLayer(p, 's', ids[0]!, 1);
    expect(stackOrder(spreadOf(p).frames).map((f) => f.id)).toEqual([ids[1], ids[0], ids[2]]);
    p = moveLayer(p, 's', ids[2]!, -1);
    expect(stackOrder(spreadOf(p).frames).map((f) => f.id)).toEqual([ids[1], ids[2], ids[0]]);
    expect(moveLayer(p, 's', ids[1]!, -1)).toBe(p); // already at the bottom
  });

  it('adds a dropped photo as a new top frame inside the safe zone', () => {
    let p = toFreeMode(gridProject(2), 's');
    p = addFreeFrame(p, 's', 'p4', { x: 570, y: 5 }, guides.safe, newId);
    const added = spreadOf(p).frames.at(-1)!;
    expect(added.photoId).toBe('p4');
    expect(added.rect.x + added.rect.w).toBeCloseTo(guides.safe.x + guides.safe.w, 6);
    expect(added.rect.y).toBeCloseTo(guides.safe.y, 6);
    expect(stackOrder(spreadOf(p).frames).at(-1)!.id).toBe(added.id);
  });
});

describe('snapping (E5)', () => {
  const spread: Spread = {
    id: 's',
    mode: 'free',
    texts: [],
    frames: [
      { id: 'a', rect: { x: 100, y: 50, w: 80, h: 60 }, crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 } },
      { id: 'b', rect: { x: 300, y: 120, w: 50, h: 50 }, crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 } },
    ],
  };
  const lines = snapLines(spread, 'b', guides);

  it('snaps an edge 2 mm from a guide, and not one further away', () => {
    // Left edge 1.9 mm right of frame a's right edge (180).
    expect(snapMove({ x: 181.9, y: 130, w: 50, h: 50 }, lines)).toMatchObject({ rect: { x: 180 }, x: 180 });
    expect(snapMove({ x: 180 + SNAP_MM, y: 130, w: 50, h: 50 }, lines).rect.x).toBe(180);
    expect(snapMove({ x: 180 + SNAP_MM + 0.1, y: 130, w: 50, h: 50 }, lines).x).toBeUndefined();
  });

  it('snaps the centre to the middle of the spread and edges to the safe zone', () => {
    const centred = snapMove({ x: 287 - 25 + 1.5, y: 130, w: 50, h: 50 }, lines);
    expect(centred.rect.x + 25).toBe(287);
    expect(snapMove({ x: 300, y: 9.5, w: 50, h: 50 }, lines).rect.y).toBe(8);
  });

  it('resizes from a handle, snapping only the moving edge, never below the minimum size', () => {
    const start = { x: 300, y: 120, w: 50, h: 50 };
    const r = resizeRect(start, 'e', 1000, 0, lines);
    expect(r.rect.x).toBe(300);
    expect(r.rect.w).toBe(1050);
    const snapped = resizeRect(start, 'w', -118.5, 0, lines); // left edge to 181.5 → frame a's 180
    expect(snapped.rect.x).toBe(180);
    expect(snapped.rect.x + snapped.rect.w).toBe(350);
    const tiny = resizeRect(start, 'nw', 100, 100, lines);
    expect(tiny.rect.w).toBe(MIN_CELL_MM);
    expect(tiny.rect.h).toBe(MIN_CELL_MM);
  });
});
