/**
 * Editing one spread (E1–E4, A4): pure functions from project to project, so each is one undo
 * step in the store and can be tested without the UI. Grid spreads stay a slicing tree whose
 * rectangles keep equal gaps; free spreads (task 14) only get the operations that need no tree.
 */
import {
  boundsOf,
  cellIds,
  clampCrop,
  cropForCell,
  fitGrid,
  isTwoPart,
  layoutByRatios,
  MAX_PHOTOS_PER_SPREAD,
  photoZone,
  printedSide,
  removeCell,
  replaceAt,
  swapCells,
  type LayoutPhoto,
  type NodePath,
  type Side,
  type SpreadArea,
  type SpreadCandidate,
} from './layout';
import { DEFAULT_BORDER_COLOR, MAX_BORDER_MM, MAX_RADIUS_MM, withLook, type LookChange } from './frameLook';
import type { Frame, FrameCrop, LayoutNode, Photo, Project, RectMm, Spread, ToEdge } from './model';
import { sortPhotos } from './photoBrowser';

export interface GridContext extends SpreadArea {
  /** Which photos of the spread reach the page edge. */
  toEdge?: ToEdge | undefined;
  /** Area for a layout that treats all photos alike: the paper or its inside. */
  zone: RectMm;
  /** All photos reach the page edge: the grid fills the zone and photos are cropped. */
  fill: boolean;
}

/** The area of a spread with these settings. */
export function areaOf(
  settings: Project['settings'],
  canvas: { w: number; h: number },
  side: Side | undefined,
  toEdge: ToEdge | undefined,
): GridContext {
  const paper = photoZone(canvas, side, 0, 0);
  const inner = photoZone(canvas, side, settings.marginMm, settings.gutterZoneMm);
  const fill = toEdge === true;
  return {
    paper,
    inner,
    marginMm: settings.marginMm,
    gapMm: settings.gapMm,
    gutterZoneMm: side ? 0 : settings.gutterZoneMm,
    toEdge,
    zone: fill ? paper : inner,
    fill,
  };
}

/** The only printed page of a spread: the album's first and last spread have one (see pages.ts). */
export function spreadSide(project: Project, spreadId: string): Side | undefined {
  const index = project.spreads.findIndex((s) => s.id === spreadId);
  return printedSide(index, project.spreads.length, project.settings);
}

export function gridContext(
  project: Project,
  canvas: { w: number; h: number },
  spreadId: string,
): GridContext {
  const toEdge = project.spreads.find((sp) => sp.id === spreadId)?.toEdge;
  return areaOf(project.settings, canvas, spreadSide(project, spreadId), toEdge);
}

/** The spread with this much of it at the page edge; absent means none, as in older projects. */
export function withToEdge(spread: Spread, toEdge: ToEdge | undefined): Spread {
  const { toEdge: _, ...rest } = spread;
  return toEdge ? { ...rest, toEdge } : rest;
}

export function withSpread(project: Project, spreadId: string, change: (spread: Spread) => Spread): Project {
  const index = project.spreads.findIndex((s) => s.id === spreadId);
  const spread = project.spreads[index];
  if (!spread) return project;
  const next = change(spread);
  if (next === spread) return project;
  const spreads = [...project.spreads];
  spreads[index] = next;
  return { ...project, spreads };
}

export const photoMap = (project: Project): Map<string, Photo> =>
  new Map(project.photos.map((p) => [p.id, p]));

const toLayoutPhoto = (p: Photo): LayoutPhoto => ({
  id: p.id,
  widthPx: p.widthPx,
  heightPx: p.heightPx,
  faces: p.faces,
  hero: p.hero,
});

/**
 * Photos of a grid spread in capture order, with `addPhotoId` among them, ready for
 * layoutSpread. Undefined when the spread cannot take a new layout: free mode, the photo is
 * already on it, or it would hold more than MAX_PHOTOS_PER_SPREAD.
 */
export function gridPhotos(
  project: Project,
  spreadId: string,
  addPhotoId?: string,
): LayoutPhoto[] | undefined {
  const spread = project.spreads.find((s) => s.id === spreadId);
  return spread?.mode === 'grid' ? spreadPhotos(project, spreadId, addPhotoId) : undefined;
}

/** Like gridPhotos, in any mode: the photos a new grid layout of the spread would hold. */
export function spreadPhotos(
  project: Project,
  spreadId: string,
  addPhotoId?: string,
): LayoutPhoto[] | undefined {
  const spread = project.spreads.find((s) => s.id === spreadId);
  if (!spread) return undefined;
  const ids = spread.frames.flatMap((f) => (f.photoId ? [f.photoId] : []));
  if (addPhotoId !== undefined) {
    if (ids.includes(addPhotoId)) return undefined;
    ids.push(addPhotoId);
  }
  if (ids.length === 0 || ids.length > MAX_PHOTOS_PER_SPREAD) return undefined;
  const photos = photoMap(project);
  const chosen = ids.flatMap((id) => {
    const p = photos.get(id);
    return p ? [p] : [];
  });
  return sortPhotos(chosen, 'time', project.settings.cameraOffsetsSec).map(toLayoutPhoto);
}

/**
 * Puts a layout candidate on a grid spread (E1 add, A4 variants). Frames keep their id and crop
 * edits are replaced by the candidate's face-aware crops; a new photo gets a new frame.
 */
export function applyCandidate(
  project: Project,
  spreadId: string,
  candidate: SpreadCandidate,
  newId: () => string = () => crypto.randomUUID(),
): Project {
  const photos = photoMap(project);
  return withSpread(project, spreadId, (spread) => {
    if (spread.mode !== 'grid') return spread;
    const byPhoto = new Map(spread.frames.flatMap((f) => (f.photoId ? [[f.photoId, f] as const] : [])));
    const frameIdOf = new Map<string, string>();
    const frames: Frame[] = Object.entries(candidate.rects).map(([photoId, rect]) => {
      const old = byPhoto.get(photoId);
      const id = old?.id ?? newId();
      frameIdOf.set(photoId, id);
      const fresh = candidate.crops[photoId] ?? { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 };
      // A crop the user zoomed or rotated is kept (moved back to cover the new shape); an
      // untouched one gets the candidate's face-aware crop.
      const photo = photos.get(photoId);
      const edited = old && (old.crop.zoom !== 1 || old.crop.rotation !== 0);
      const crop = edited && photo ? clampCrop(photo, rect, old.crop) : fresh;
      return { ...old, id, photoId, rect, crop };
    });
    const remap = (node: LayoutNode): LayoutNode =>
      node.kind === 'cell'
        ? { kind: 'cell', frameId: frameIdOf.get(node.frameId) ?? node.frameId }
        : { ...node, children: node.children.map(remap) };
    return { ...withToEdge(spread, candidate.toEdge), tree: remap(candidate.tree), frames };
  });
}

/** Photo aspect for a frame, or its current shape when it has no photo. */
function aspectFor(frame: Frame, photos: Map<string, Photo>): number {
  const p = frame.photoId ? photos.get(frame.photoId) : undefined;
  return p ? p.widthPx / p.heightPx : frame.rect.w / frame.rect.h;
}

/** Frames moved to `rects`, with crops kept but moved back to cover the new shapes. */
function placeFrames(frames: Frame[], rects: Record<string, RectMm>, photos: Map<string, Photo>): Frame[] {
  return frames.map((f) => {
    const rect = rects[f.id] ?? f.rect;
    const p = f.photoId ? photos.get(f.photoId) : undefined;
    return { ...f, rect, crop: p ? clampCrop(p, rect, f.crop) : f.crop };
  });
}

/** Fits a grid spread's tree to the zone again (after its photos changed shape or count). */
function refit(
  spread: Spread,
  tree: LayoutNode | undefined,
  frames: Frame[],
  photos: Map<string, Photo>,
  ctx: GridContext,
): Spread {
  if (!tree) {
    const { tree: _, ...rest } = spread;
    return { ...rest, frames };
  }
  const byId = new Map(frames.map((f) => [f.id, f]));
  const fit = fitGrid(
    tree,
    (id) => {
      const f = byId.get(id);
      return f ? aspectFor(f, photos) : 1;
    },
    ctx,
    ctx.toEdge,
  );
  return { ...spread, tree: fit.tree, frames: placeFrames(frames, fit.rects, photos) };
}

/**
 * Swaps two frames' photos (E2). In a grid spread the cells trade places in the tree and the
 * tree is fitted again, so each photo keeps a cell of its own shape; in a free spread the photos
 * trade frames. Both get face-aware crops for their new frames.
 */
export function swapFrames(
  project: Project,
  spreadId: string,
  a: string,
  b: string,
  ctx: GridContext,
): Project {
  if (a === b) return project;
  const photos = photoMap(project);
  return withSpread(project, spreadId, (spread) => {
    const fa = spread.frames.find((f) => f.id === a);
    const fb = spread.frames.find((f) => f.id === b);
    if (!fa || !fb || fa.locked || fb.locked) return spread;
    // `from` holds the photo now; its look goes with it.
    const recrop = (frame: Frame, from: Frame, rect: RectMm): Frame => {
      const { photoId } = from;
      const p = photoId ? photos.get(photoId) : undefined;
      const { photoId: _, ...rest } = withLook(frame, from);
      return {
        ...rest,
        ...(photoId ? { photoId } : {}),
        rect,
        crop: p ? cropForCell(p, rect.w / rect.h) : frame.crop,
      };
    };
    if (spread.mode === 'grid' && spread.tree) {
      // The cells swap in the tree; each photo stays in its frame, so ids follow the photo.
      const swapped = refit(spread, swapCells(spread.tree, a, b), spread.frames, photos, ctx);
      return {
        ...swapped,
        frames: swapped.frames.map((f) => (f.id === a || f.id === b ? recrop(f, f, f.rect) : f)),
      };
    }
    return {
      ...spread,
      frames: spread.frames.map((f) =>
        f.id === a ? recrop(fa, fb, fa.rect) : f.id === b ? recrop(fb, fa, fb.rect) : f,
      ),
    };
  });
}

/** Removes a frame and its photo from the spread; a grid spread closes the gap (E1). */
export function removeFrame(project: Project, spreadId: string, frameId: string, ctx: GridContext): Project {
  const photos = photoMap(project);
  return withSpread(project, spreadId, (spread) => {
    const frame = spread.frames.find((f) => f.id === frameId);
    if (!frame || frame.locked) return spread;
    const frames = spread.frames.filter((f) => f.id !== frameId);
    if (spread.mode === 'grid' && spread.tree) {
      const tree = removeCell(spread.tree, frameId);
      // A mixed layout that lost one of its two parts has only whole photos left.
      const lostPart =
        typeof spread.toEdge === 'string' &&
        (!isTwoPart(spread.tree) ||
          spread.tree.children.some((c) => c.kind === 'cell' && c.frameId === frameId));
      return lostPart
        ? refit(withToEdge(spread, undefined), tree, frames, photos, { ...ctx, toEdge: undefined })
        : refit(spread, tree, frames, photos, ctx);
    }
    return { ...spread, frames };
  });
}

/** A part of a grid whose frames share one box, so the dividers inside it can be dragged. */
export interface GridPart {
  /** Where the part is in the spread's tree. */
  path: NodePath;
  tree: LayoutNode;
  box: RectMm;
}

/** The whole grid, or the two parts of a mixed one: each has its own box and no divider between them. */
export function gridParts(spread: Spread): GridPart[] {
  if (spread.mode !== 'grid' || !spread.tree) return [];
  const parts: { path: NodePath; tree: LayoutNode }[] =
    typeof spread.toEdge === 'string' && isTwoPart(spread.tree)
      ? spread.tree.children.map((tree, i) => ({ path: [i], tree }))
      : [{ path: [], tree: spread.tree }];
  return parts.flatMap((part) => {
    const ids = new Set(cellIds(part.tree));
    const box = boundsOf(spread.frames.filter((f) => ids.has(f.id)).map((f) => f.rect));
    return box ? [{ ...part, box }] : [];
  });
}

/**
 * Sets a grid spread's tree, or its part at `path` (e.g. after a divider moved), and lays the
 * frames in it out by the ratios (E3).
 */
export function setGridTree(
  project: Project,
  spreadId: string,
  tree: LayoutNode,
  box: RectMm,
  gap: number,
  path: NodePath = [],
): Project {
  const photos = photoMap(project);
  return withSpread(project, spreadId, (spread) => {
    if (spread.mode !== 'grid') return spread;
    const { rects } = layoutByRatios(tree, box, gap);
    const whole = spread.tree ? replaceAt(spread.tree, path, tree) : tree;
    return { ...spread, tree: whole, frames: placeFrames(spread.frames, rects, photos) };
  });
}

/** Sets a frame's pan, zoom and rotation (E4), moved back so the photo covers the frame. */
export function setFrameCrop(project: Project, spreadId: string, frameId: string, crop: FrameCrop): Project {
  const photos = photoMap(project);
  return withSpread(project, spreadId, (spread) => {
    const frame = spread.frames.find((f) => f.id === frameId);
    const photo = frame?.photoId ? photos.get(frame.photoId) : undefined;
    if (!frame || !photo) return spread;
    const next = clampCrop(photo, frame.rect, crop);
    const c = frame.crop;
    if (next.zoom === c.zoom && next.cx === c.cx && next.cy === c.cy && next.rotation === c.rotation)
      return spread;
    return { ...spread, frames: spread.frames.map((f) => (f.id === frameId ? { ...f, crop: next } : f)) };
  });
}

/** Changes a frame's look; what is not named stays. Works on locked frames: nothing moves. */
export function setFrameLook(
  project: Project,
  spreadId: string,
  frameId: string,
  change: LookChange,
): Project {
  const clamp = (v: number, max: number): number => Math.max(0, Math.min(max, v));
  return withSpread(project, spreadId, (spread) => {
    const frame = spread.frames.find((f) => f.id === frameId);
    if (!frame) return spread;
    const widthMm = clamp(change.borderMm ?? frame.border?.widthMm ?? 0, MAX_BORDER_MM);
    const color = change.borderColor ?? frame.border?.color ?? DEFAULT_BORDER_COLOR;
    const filter = change.bw === undefined ? frame.filter : change.bw ? 'bw' : undefined;
    const next = withLook(frame, {
      ...(filter ? { filter } : {}),
      // A chosen colour is remembered while the width is 0.
      ...(widthMm > 0 || color !== DEFAULT_BORDER_COLOR ? { border: { widthMm, color } } : {}),
      radiusMm: clamp(change.radiusMm ?? frame.radiusMm ?? 0, MAX_RADIUS_MM),
    });
    const same =
      next.filter === frame.filter &&
      next.radiusMm === frame.radiusMm &&
      next.border?.widthMm === frame.border?.widthMm &&
      next.border?.color === frame.border?.color;
    return same ? spread : { ...spread, frames: spread.frames.map((f) => (f.id === frameId ? next : f)) };
  });
}

/**
 * Lays a grid spread out to the edge of its printed pages, or back inside the margin with whole
 * photos. The arrangement stays; crops the user zoomed or turned are kept as far as they cover.
 */
export function setToEdge(
  project: Project,
  spreadId: string,
  toEdge: boolean,
  canvas: { w: number; h: number },
): Project {
  const flagged = withSpread(project, spreadId, (spread) => {
    if (spread.mode !== 'grid' || (spread.toEdge ?? false) === toEdge) return spread;
    return withToEdge(spread, toEdge);
  });
  if (flagged === project) return project;
  const photos = photoMap(project);
  const ctx = gridContext(flagged, canvas, spreadId);
  return withSpread(flagged, spreadId, (spread) => {
    if (!spread.tree) return spread;
    const fitted = refit(spread, spread.tree, spread.frames, photos, ctx);
    return {
      ...fitted,
      frames: fitted.frames.map((f) => {
        const photo = f.photoId ? photos.get(f.photoId) : undefined;
        const untouched = f.crop.zoom === 1 && f.crop.rotation === 0;
        return photo && untouched ? { ...f, crop: cropForCell(photo, f.rect.w / f.rect.h) } : f;
      }),
    };
  });
}
