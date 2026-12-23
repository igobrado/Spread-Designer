/** Spread edits started from the UI (E1–E4, A4). Each one is a single undo step. */
import { MAX_PHOTOS_PER_SPREAD, type SpreadCandidate } from '@shared/layout';
import type { LayoutNode, Project } from '@shared/model';
import {
  addSpread,
  applyTemplate,
  canSaveTemplate,
  deleteSpread,
  deleteTemplate,
  movePhoto,
  moveSpread,
  photoCount,
  saveTemplate,
} from '@shared/albumEdit';
import { setSpreadFull, settleEnds } from '@shared/albumEnds';
import { addFreeFrame, moveLayer, setLocked, toFreeMode, toGridMode } from '@shared/freeEdit';
import { guidesFor } from '@shared/guides';
import { addTextBox, DEFAULT_TEXT } from '@shared/text';
import {
  applyCandidate,
  gridContext,
  gridPhotos,
  removeFrame,
  setToEdge,
  spreadPhotos,
  spreadSide,
} from '@shared/spreadEdit';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import { useEditorStore } from './editorStore';
import { useFonts } from './fonts';
import { layoutCandidates } from './layoutWorker';

const t = strings.editor;
type Canvas = { w: number; h: number };

const VARIANTS = 12;

async function candidatesFor(spreadId: string, canvas: Canvas, addPhotoId?: string, max = 1) {
  const project = useProjectStore.getState().project;
  if (!project) return undefined;
  const photos = gridPhotos(project, spreadId, addPhotoId);
  if (!photos) return undefined;
  const ctx = gridContext(project, canvas, spreadId);
  return layoutCandidates(photos, ctx.zone, {
    gapMm: ctx.gapMm,
    gutterZoneMm: ctx.gutterZoneMm,
    fill: ctx.fill,
    maxCandidates: max,
  });
}

/**
 * Drops a photo on a spread. In a grid it becomes a new cell and the spread is laid out again
 * (E1); in free mode it becomes a new top frame where it was dropped (E5), or in the middle of the
 * safe zone without `at`. A photo dragged off another spread (`fromSpreadId`) moves here.
 */
export async function addPhotoToSpread(
  spreadId: string,
  photoId: string,
  canvas: Canvas,
  drop: { at?: { x: number; y: number }; fromSpreadId?: string | undefined } = {},
): Promise<void> {
  if (drop.fromSpreadId === spreadId) return;
  const { project, update } = useProjectStore.getState();
  const spread = project?.spreads.find((s) => s.id === spreadId);
  if (!project || !spread) return;
  const notice = useEditorStore.getState().showNotice;
  if (spread.frames.some((f) => f.photoId === photoId)) return notice(t.alreadyOnSpread);
  const from = project.spreads.find((s) => s.id === drop.fromSpreadId);
  if (from?.frames.some((f) => f.photoId === photoId && f.locked)) return notice(strings.frame.locked);

  let place: (p: Project) => Project;
  if (spread.mode === 'free') {
    const safe = guidesFor(canvas, project.settings, spreadSide(project, spread.id)).safe;
    const at = drop.at ?? { x: safe.x + safe.w / 2, y: safe.y + safe.h / 2 };
    place = (p) => addFreeFrame(p, spreadId, photoId, at, safe);
  } else {
    if (spread.frames.length >= MAX_PHOTOS_PER_SPREAD) return notice(t.spreadFull(MAX_PHOTOS_PER_SPREAD));
    const best = (await candidatesFor(spreadId, canvas, photoId))?.[0];
    if (!best) return;
    place = (p) => applyCandidate(p, spreadId, best);
  }
  update((p) => (from ? movePhoto(p, photoId, from.id, spreadId, canvas, place) : place(p)));
  if (openSpread()?.id !== spreadId) revealPhoto(photoId, spreadId);
}

/** Opens a spread that holds the photo and selects it there: the open spread first, then the album's order. */
export function revealPhoto(photoId: string, spreadId?: string): void {
  const spreads = useProjectStore.getState().project?.spreads ?? [];
  const holds = (i: number): boolean =>
    (spreadId === undefined || spreads[i]?.id === spreadId) &&
    Boolean(spreads[i]?.frames.some((f) => f.photoId === photoId));
  const open = useEditorStore.getState().spreadIndex;
  const index = holds(open) ? open : spreads.findIndex((_, i) => holds(i));
  const frame = spreads[index]?.frames.find((f) => f.photoId === photoId);
  if (frame) useEditorStore.getState().openFrame(index, frame.id);
}

/** Removes the selected frame's photo from the open spread. */
export function removeSelectedFrame(canvas: Canvas): void {
  const { project, update } = useProjectStore.getState();
  const { spreadIndex, selectedFrameId, selectFrame } = useEditorStore.getState();
  const spread = project?.spreads[spreadIndex];
  const frame = spread?.frames.find((f) => f.id === selectedFrameId);
  if (!project || !spread || !frame || frame.locked) return;
  update((p) => removeFrame(p, spread.id, frame.id, gridContext(p, canvas, spread.id)));
  selectFrame(undefined);
}

/** Tree shape with frame ids replaced by photo ids, to find the current layout among candidates. */
function shapeOf(node: LayoutNode, photoOf: (frameId: string) => string | undefined): string {
  return node.kind === 'cell'
    ? (photoOf(node.frameId) ?? '?')
    : `${node.dir}(${node.children.map((c) => shapeOf(c, photoOf)).join(',')})`;
}

let variants: { spreadId: string; key: string; candidates: SpreadCandidate[] } | undefined;

/** Layouts of the open grid spread for its photos, best first; cached until its photos change (A4). */
export async function loadVariants(canvas: Canvas): Promise<SpreadCandidate[] | undefined> {
  const { project } = useProjectStore.getState();
  const spread = project?.spreads[useEditorStore.getState().spreadIndex];
  if (!project || !spread || spread.mode !== 'grid' || !spread.tree) return undefined;
  const photoIds = spread.frames.flatMap((f) => (f.photoId ? [f.photoId] : [])).sort();
  const key = `${photoIds.join('|')}@${JSON.stringify(project.settings)}@${spreadSide(project, spread.id)}@${Boolean(spread.toEdge)}`;
  if (variants?.spreadId !== spread.id || variants.key !== key) {
    const candidates = await candidatesFor(spread.id, canvas, undefined, VARIANTS);
    if (!candidates) return undefined;
    variants = { spreadId: spread.id, key, candidates };
  }
  return variants.candidates;
}

/** Index of the candidate that matches the spread's current layout, or -1. */
export function currentVariant(spreadId: string, candidates: readonly SpreadCandidate[]): number {
  const latest = useProjectStore.getState().project?.spreads.find((s) => s.id === spreadId);
  if (!latest?.tree) return -1;
  const photoOf = new Map(latest.frames.map((f) => [f.id, f.photoId]));
  const current = shapeOf(latest.tree, (id) => photoOf.get(id));
  return candidates.findIndex((c) => shapeOf(c.tree, (id) => id) === current);
}

/** Lays the open spread out as `candidate`; the other spreads stay as they are. One undo step. */
export function applyVariant(candidate: SpreadCandidate): void {
  const { project } = useProjectStore.getState();
  const spread = project?.spreads[useEditorStore.getState().spreadIndex];
  if (!spread) return;
  useProjectStore.getState().update((p) => applyCandidate(p, spread.id, candidate));
}

/** Shows the next or previous layout of the open spread; the other spreads stay as they are (A4). */
export async function cycleVariant(delta: number, canvas: Canvas): Promise<void> {
  const { project } = useProjectStore.getState();
  const { spreadIndex, showNotice } = useEditorStore.getState();
  const spread = project?.spreads[spreadIndex];
  if (!project || !spread) return;
  if (spread.mode !== 'grid' || !spread.tree) return showNotice(t.noVariants);
  const candidates = await loadVariants(canvas);
  if (!candidates) return;
  if (candidates.length < 2) return showNotice(t.noVariants);
  // The spread may have changed since the last press (undo, swap): find where it is now.
  const at = currentVariant(spread.id, candidates);
  const next =
    ((((at < 0 ? (delta > 0 ? -1 : 0) : at) + delta) % candidates.length) + candidates.length) %
    candidates.length;
  const candidate = candidates[next];
  if (!candidate) return;
  useProjectStore.getState().update((p) => applyCandidate(p, spread.id, candidate));
  showNotice(t.variant(next + 1, candidates.length));
}

const openSpread = () => {
  const project = useProjectStore.getState().project;
  return project?.spreads[useEditorStore.getState().spreadIndex];
};

/** Free mode keeps every frame where it is; grid mode lays the photos out again (E5). */
export async function toggleSpreadMode(canvas: Canvas): Promise<void> {
  const spread = openSpread();
  const project = useProjectStore.getState().project;
  if (!spread || !project) return;
  const { update } = useProjectStore.getState();
  if (spread.mode === 'grid') return update((p) => toFreeMode(p, spread.id));
  const photos = spreadPhotos(project, spread.id);
  if (!photos && spread.frames.length > MAX_PHOTOS_PER_SPREAD) {
    return useEditorStore.getState().showNotice(t.tooManyForGrid(MAX_PHOTOS_PER_SPREAD));
  }
  const ctx = gridContext(project, canvas, spread.id);
  const best = photos
    ? (
        await layoutCandidates(photos, ctx.zone, {
          gapMm: ctx.gapMm,
          gutterZoneMm: ctx.gutterZoneMm,
          fill: ctx.fill,
          maxCandidates: 1,
        })
      )[0]
    : undefined;
  update((p) => toGridMode(p, spread.id, best));
}

/** Lays the open grid spread out to the page edge, or back inside the margin. */
export function setOpenToEdge(toEdge: boolean, canvas: Canvas): void {
  const spread = openSpread();
  if (spread) useProjectStore.getState().update((p) => setToEdge(p, spread.id, toEdge, canvas));
}

/** Uses both pages of the first or last spread, or only one. */
export function setEndFull(end: 'first' | 'last', full: boolean, canvas: Canvas): void {
  useProjectStore.getState().update((p) => setSpreadFull(p, end, full, canvas));
}

/** Moves the selected frame one layer up or down (free mode). */
export function moveSelectedLayer(delta: 1 | -1): void {
  const spread = openSpread();
  const frameId = useEditorStore.getState().selectedFrameId;
  if (spread && frameId) useProjectStore.getState().update((p) => moveLayer(p, spread.id, frameId, delta));
}

/** Locks or unlocks the selected frame. */
export function toggleSelectedLock(): void {
  const spread = openSpread();
  const frameId = useEditorStore.getState().selectedFrameId;
  const frame = spread?.frames.find((f) => f.id === frameId);
  if (spread && frame)
    useProjectStore.getState().update((p) => setLocked(p, spread.id, frame.id, !frame.locked));
}

/** Adds an empty spread after the open one and opens it (E8). */
export function addSpreadAfterCurrent(canvas: Canvas): void {
  const { project, update } = useProjectStore.getState();
  if (!project) return;
  const editor = useEditorStore.getState();
  const at = project.spreads.length === 0 ? 0 : editor.spreadIndex + 1;
  update((p) => settleEnds(p, addSpread(p, at), canvas));
  editor.setSpread(at);
}

/** Deletes the open spread; the next one (or the new last one) opens. */
export function deleteCurrentSpread(canvas: Canvas): void {
  const spread = openSpread();
  if (!spread) return;
  useProjectStore.getState().update((p) => settleEnds(p, deleteSpread(p, spread.id), canvas));
  const count = useProjectStore.getState().project?.spreads.length ?? 0;
  const editor = useEditorStore.getState();
  editor.setSpread(Math.min(editor.spreadIndex, Math.max(0, count - 1)));
}

/** Moves a spread in the album; the moved spread stays open. One undo step (E8). */
export function moveSpreadTo(from: number, to: number, canvas: Canvas): void {
  useProjectStore.getState().update((p) => settleEnds(p, moveSpread(p, from, to), canvas));
  useEditorStore.getState().setSpread(to);
}

/** Saves the open spread's layout as a template (E10). */
export function saveCurrentTemplate(): void {
  const spread = openSpread();
  const project = useProjectStore.getState().project;
  if (!spread || !project) return;
  if (!canSaveTemplate(project, spread.id))
    return useEditorStore.getState().showNotice(strings.templates.cannotSave);
  const count = photoCount(spread);
  const n = project.savedLayouts.filter((t) => t.photoCount === count).length + 1;
  useProjectStore.getState().update((p) => saveTemplate(p, spread.id, strings.templates.name(count, n)));
}

/** Lays the open spread out with a saved template (E10). */
export function applyTemplateToCurrent(templateId: string, canvas: Canvas): void {
  const spread = openSpread();
  if (!spread) return;
  useProjectStore
    .getState()
    .update((p) => applyTemplate(p, spread.id, templateId, gridContext(p, canvas, spread.id)));
}

export function removeTemplate(templateId: string): void {
  useProjectStore.getState().update((p) => deleteTemplate(p, templateId));
}

/** Adds a text box in the middle of the open spread's safe zone and selects it (T1). */
export function addTextToSpread(canvas: Canvas): void {
  const spread = openSpread();
  const project = useProjectStore.getState().project;
  if (!spread || !project) return;
  const id = crypto.randomUUID();
  const safe = guidesFor(canvas, project.settings, spreadSide(project, spread.id)).safe;
  // The default font where it is installed, otherwise the first installed one.
  const { loaded, installed, families } = useFonts.getState();
  const fontFamily =
    !loaded || installed.has(DEFAULT_TEXT.fontFamily) ? DEFAULT_TEXT.fontFamily : families[0];
  useProjectStore
    .getState()
    .update((p) => addTextBox(p, spread.id, safe, id, fontFamily ? { fontFamily } : {}));
  useEditorStore.getState().selectText(id);
}
