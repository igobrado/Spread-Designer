/**
 * The album as a whole (E8) and saved layouts (E10): reorder, add and delete spreads, save a
 * spread's layout as a template and apply it to another spread. Pure, one undo step each.
 */
import { withLook } from './frameLook';
import { cropForCell, fitGrid } from './layout';
import type { Frame, LayoutNode, LayoutTemplate, Project, Spread } from './model';
import {
  gridContext,
  photoMap,
  removeFrame,
  setFrameCrop,
  spreadPhotos,
  withSpread,
  withToEdge,
  type GridContext,
} from './spreadEdit';

/** Moves the spread at `from` so it ends up at index `to`. */
export function moveSpread(project: Project, from: number, to: number): Project {
  const n = project.spreads.length;
  if (from === to || from < 0 || from >= n || to < 0 || to >= n) return project;
  const spreads = [...project.spreads];
  const [moved] = spreads.splice(from, 1);
  spreads.splice(to, 0, moved as Spread);
  return { ...project, spreads };
}

/**
 * Moves a photo to another spread in one step: `place` puts it on the target, then it leaves its
 * old spread, which closes the gap. A zoom or rotation the user set and the frame's look go with it. Nothing changes
 * when the frame is locked or `place` does not take the photo.
 */
export function movePhoto(
  project: Project,
  photoId: string,
  fromId: string,
  toId: string,
  canvas: { w: number; h: number },
  place: (project: Project) => Project,
): Project {
  const frameIn = (p: Project, spreadId: string): Frame | undefined =>
    p.spreads.find((s) => s.id === spreadId)?.frames.find((f) => f.photoId === photoId);
  const old = frameIn(project, fromId);
  if (!old || old.locked || fromId === toId || frameIn(project, toId)) return project;
  const placed = place(project);
  const added = frameIn(placed, toId);
  if (!added) return project;
  const edited = old.crop.zoom !== 1 || old.crop.rotation !== 0;
  const cropped = edited ? setFrameCrop(placed, toId, added.id, old.crop) : placed;
  const looked = withSpread(cropped, toId, (s) => ({
    ...s,
    frames: s.frames.map((f) => (f.id === added.id ? withLook(f, old) : f)),
  }));
  return removeFrame(looked, fromId, old.id, gridContext(looked, canvas, fromId));
}

/** Inserts an empty grid spread at `at` (clamped to the album). */
export function addSpread(project: Project, at: number, id: string = crypto.randomUUID()): Project {
  const spreads = [...project.spreads];
  spreads.splice(Math.max(0, Math.min(at, spreads.length)), 0, { id, mode: 'grid', frames: [], texts: [] });
  return { ...project, spreads };
}

export function deleteSpread(project: Project, spreadId: string): Project {
  const spreads = project.spreads.filter((s) => s.id !== spreadId);
  return spreads.length === project.spreads.length ? project : { ...project, spreads };
}

/** Of these photos, the ones in a locked frame somewhere in the album: they cannot be removed. */
export function lockedPhotos(project: Project, ids: ReadonlySet<string>): Set<string> {
  const locked = project.spreads.flatMap((s) => s.frames.filter((f) => f.locked).map((f) => f.photoId));
  return new Set(locked.filter((id): id is string => id !== undefined && ids.has(id)));
}

/**
 * Removes photos from the project and from every spread they are on; the files are not touched.
 * Photos in a locked frame stay. Returns the same project when nothing was removed.
 */
export function removePhotos(
  project: Project,
  ids: ReadonlySet<string>,
  canvas: { w: number; h: number },
): Project {
  const locked = lockedPhotos(project, ids);
  const gone = (id: string | undefined): boolean => id !== undefined && ids.has(id) && !locked.has(id);
  const photos = project.photos.filter((p) => !gone(p.id));
  if (photos.length === project.photos.length) return project;
  let next = project;
  for (const spread of project.spreads) {
    for (const frame of spread.frames) {
      if (gone(frame.photoId))
        next = removeFrame(next, spread.id, frame.id, gridContext(next, canvas, spread.id));
    }
  }
  return { ...next, photos };
}

/** Number of photos on a spread. */
export const photoCount = (spread: Spread): number => spread.frames.filter((f) => f.photoId).length;

/**
 * The tree of a grid spread with its cells numbered by the photos' capture order ('0', '1', …),
 * so it can be applied to any spread with as many photos. Undefined for free or empty spreads.
 */
function templateTree(project: Project, spread: Spread): LayoutNode | undefined {
  if (spread.mode !== 'grid' || !spread.tree) return undefined;
  const ordered = spreadPhotos(project, spread.id);
  if (!ordered || ordered.length !== spread.frames.length) return undefined;
  const indexOfPhoto = new Map(ordered.map((p, i) => [p.id, String(i)]));
  const indexOfFrame = new Map(
    spread.frames.map((f) => [f.id, f.photoId ? indexOfPhoto.get(f.photoId) : undefined]),
  );
  let complete = true;
  const renumber = (node: LayoutNode): LayoutNode => {
    if (node.kind === 'cell') {
      const index = indexOfFrame.get(node.frameId);
      if (index === undefined) complete = false;
      return { kind: 'cell', frameId: index ?? node.frameId };
    }
    return { ...node, children: node.children.map(renumber) };
  };
  const tree = renumber(spread.tree);
  return complete ? tree : undefined;
}

export function canSaveTemplate(project: Project, spreadId: string): boolean {
  const spread = project.spreads.find((s) => s.id === spreadId);
  return Boolean(spread && templateTree(project, spread));
}

/** Saves the spread's layout as a template (E10). */
export function saveTemplate(
  project: Project,
  spreadId: string,
  name: string,
  id: string = crypto.randomUUID(),
): Project {
  const spread = project.spreads.find((s) => s.id === spreadId);
  const tree = spread && templateTree(project, spread);
  if (!spread || !tree) return project;
  const template: LayoutTemplate = {
    id,
    name,
    photoCount: photoCount(spread),
    tree,
    toEdge: spread.toEdge ?? false,
  };
  return { ...project, savedLayouts: [...project.savedLayouts, template] };
}

export function deleteTemplate(project: Project, templateId: string): Project {
  const savedLayouts = project.savedLayouts.filter((t) => t.id !== templateId);
  return savedLayouts.length === project.savedLayouts.length ? project : { ...project, savedLayouts };
}

/** Templates that fit a spread: the same number of photos. */
export function templatesFor(project: Project, spread: Spread): LayoutTemplate[] {
  const count = photoCount(spread);
  return project.savedLayouts.filter((t) => t.photoCount === count);
}

/**
 * Applies a template to a spread with as many photos (E10): the n-th photo by capture order goes
 * to cell n, and the template's arrangement is fitted to the photos' own shapes, so only those
 * it puts at the page edge are cropped. The spread becomes a grid spread.
 */
export function applyTemplate(
  project: Project,
  spreadId: string,
  templateId: string,
  ctx: GridContext,
  newId: () => string = () => crypto.randomUUID(),
): Project {
  const template = project.savedLayouts.find((t) => t.id === templateId);
  const photos = photoMap(project);
  return withSpread(project, spreadId, (spread) => {
    const ordered = spreadPhotos(project, spreadId);
    if (!template || !ordered || ordered.length !== template.photoCount) return spread;
    // An older template does not say, so it follows the spread, where both parts were always alike.
    const toEdge = template.toEdge ?? ctx.toEdge === true;
    const byPhoto = new Map(spread.frames.flatMap((f) => (f.photoId ? [[f.photoId, f] as const] : [])));
    const frameIdOfCell = new Map(ordered.map((p, i) => [String(i), byPhoto.get(p.id)?.id ?? newId()]));
    const remap = (node: LayoutNode): LayoutNode =>
      node.kind === 'cell'
        ? { kind: 'cell', frameId: frameIdOfCell.get(node.frameId) ?? node.frameId }
        : { ...node, children: node.children.map(remap) };
    const photoOfCell = new Map(ordered.map((p, i) => [frameIdOfCell.get(String(i)), p]));
    const aspectOf = (id: string): number => {
      const p = photoOfCell.get(id);
      return p ? p.widthPx / p.heightPx : 1;
    };
    const { tree, rects } = fitGrid(remap(template.tree), aspectOf, ctx, toEdge);
    const frames: Frame[] = ordered.map((p, i) => {
      const id = frameIdOfCell.get(String(i)) as string;
      const old = byPhoto.get(p.id);
      const rect = rects[id] ?? old?.rect ?? ctx.zone;
      const photo = photos.get(p.id);
      const {
        z: _z,
        locked: _locked,
        ...rest
      } = old ?? { id, crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 } };
      return {
        ...rest,
        id,
        photoId: p.id,
        rect,
        crop: photo ? cropForCell(photo, rect.w / rect.h) : rest.crop,
      };
    });
    return { ...withToEdge(spread, toEdge), mode: 'grid', tree, frames };
  });
}
