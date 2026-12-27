/** Spread edits started from the UI (E1–E4, A4). Each one is a single undo step. */
import { MAX_PHOTOS_PER_SPREAD, type LayoutChoices, type SpreadCandidate } from '@shared/layout';
import type { LayoutNode, Project, Spread, ToEdge } from '@shared/model';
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
import { hasItemsPast, isSlideEmpty, setSlides, slideAt, slidesOf } from '@shared/carousel';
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
import { canvasView } from './canvasView';
import { useEditorStore } from './editorStore';
import { useFonts } from './fonts';
import { findBest, findChoices } from './layoutWorker';

const t = strings.editor;
type Canvas = { w: number; h: number };

/** True, with a notice, when the open project is a carousel, which has one free spread. */
export function albumOnly(): boolean {
  if (!slidesOf(useProjectStore.getState().project)) return false;
  useEditorStore.getState().showNotice(strings.carousel.albumOnly);
  return true;
}

/** The slide of a carousel at `x` (mm). */
function slideUnder(project: Project, canvas: Canvas, x: number) {
  const slides = slidesOf(project);
  if (!slides) return undefined;
  return guidesFor(canvas, project.settings, undefined, slides).slides?.[slideAt(canvas, slides, x)];
}

/** Adds a slide at the end of the carousel, or removes the last one if nothing would be lost. */
export function changeSlides(delta: 1 | -1, canvas: Canvas): void {
  const { project, update } = useProjectStore.getState();
  const slides = slidesOf(project);
  if (!project || !slides) return;
  const next = slides + delta;
  if (delta < 0 && hasItemsPast(project, (canvas.w / slides) * next))
    return useEditorStore.getState().showNotice(strings.carousel.notEmpty);
  update((p) => setSlides(p, next));
}

/** The best layout of a grid spread's photos, with `addPhotoId` among them. */
async function bestFor(spreadId: string, canvas: Canvas, addPhotoId?: string) {
  const project = useProjectStore.getState().project;
  const photos = project && gridPhotos(project, spreadId, addPhotoId);
  if (!project || !photos) return undefined;
  const ctx = gridContext(project, canvas, spreadId);
  return findBest(photos, ctx, ctx.toEdge);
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
    // On a carousel the photo goes to the slide under it, and fills it if the slide is empty.
    const slide = slideUnder(project, canvas, at.x);
    const fill = slide && isSlideEmpty(spread, slide.rect) ? slide.rect : undefined;
    place = (p) => addFreeFrame(p, spreadId, photoId, at, slide?.safe ?? safe, undefined, fill);
  } else {
    if (spread.frames.length >= MAX_PHOTOS_PER_SPREAD) return notice(t.spreadFull(MAX_PHOTOS_PER_SPREAD));
    const best = await bestFor(spreadId, canvas, photoId);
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

/** What tells layouts apart: the tree with photo ids for frame ids, and what reaches the page edge. */
function shapeOf(
  { tree, toEdge }: { tree?: LayoutNode; toEdge?: ToEdge },
  photoOf: (frameId: string) => string | undefined,
): string {
  const walk = (node: LayoutNode): string =>
    node.kind === 'cell'
      ? (photoOf(node.frameId) ?? '?')
      : `${node.dir}(${node.children.map(walk).join(',')})`;
  const share = typeof toEdge === 'string' && tree?.kind === 'split' ? tree.ratios[0]?.toFixed(2) : '';
  return `${toEdge || ''}${share}:${tree ? walk(tree) : ''}`;
}

/** Everything the layouts of a spread depend on; they are found again when it changes. */
export function choicesKey(project: Project, spread: Spread): string {
  const photos = new Map(project.photos.map((p) => [p.id, p]));
  const onSpread = spread.frames.flatMap((f) => (f.photoId ? [f.photoId] : [])).sort();
  const seen = onSpread.map(
    (id) => `${id}${photos.get(id)?.hero ? '*' : ''}${photos.get(id)?.faces.length ?? 0}`,
  );
  return `${spread.id}:${spread.mode}:${seen.join('|')}@${JSON.stringify(project.settings)}@${JSON.stringify(project.lab)}@${spreadSide(project, spread.id)}`;
}

let choices: { key: string; found: LayoutChoices } | undefined;

/** Layouts offered for the open grid spread; kept until what they depend on changes (A4). */
export async function loadChoices(canvas: Canvas): Promise<LayoutChoices | undefined> {
  const { project } = useProjectStore.getState();
  const spread = project?.spreads[useEditorStore.getState().spreadIndex];
  if (!project || !spread?.tree) return undefined;
  const key = choicesKey(project, spread);
  if (choices?.key !== key) {
    const photos = gridPhotos(project, spread.id);
    if (!photos) return undefined;
    const found = await findChoices(photos, gridContext(project, canvas, spread.id));
    choices = { key, found };
    return found;
  }
  return choices.found;
}

/** Index of the candidate that matches the spread's current layout, or -1. */
export function currentVariant(spread: Spread, candidates: readonly SpreadCandidate[]): number {
  if (!spread.tree) return -1;
  const photoOf = new Map(spread.frames.map((f) => [f.id, f.photoId]));
  const current = shapeOf(spread, (id) => photoOf.get(id));
  return candidates.findIndex((c) => shapeOf(c, (id) => id) === current);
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
  const found = await loadChoices(canvas);
  if (!found) return;
  const candidates = [...found.inOrder, ...found.rearranged];
  if (candidates.length < 2) return showNotice(t.noVariants);
  // The spread may have changed since the last press (undo, swap): find where it is now.
  const latest = useProjectStore.getState().project?.spreads.find((s) => s.id === spread.id);
  const at = latest ? currentVariant(latest, candidates) : -1;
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
  if (!spread || !project || albumOnly()) return;
  const { update } = useProjectStore.getState();
  if (spread.mode === 'grid') return update((p) => toFreeMode(p, spread.id));
  const photos = spreadPhotos(project, spread.id);
  if (!photos && spread.frames.length > MAX_PHOTOS_PER_SPREAD) {
    return useEditorStore.getState().showNotice(t.tooManyForGrid(MAX_PHOTOS_PER_SPREAD));
  }
  const ctx = gridContext(project, canvas, spread.id);
  const best = photos ? await findBest(photos, ctx, ctx.toEdge) : undefined;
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
  if (!project || albumOnly()) return;
  const editor = useEditorStore.getState();
  const at = project.spreads.length === 0 ? 0 : editor.spreadIndex + 1;
  update((p) => settleEnds(p, addSpread(p, at), canvas));
  editor.setSpread(at);
}

/**
 * Adds a spread at the end of the album with this photo on it and opens it: one undo step. A photo
 * dragged off another spread (`fromSpreadId`) moves here.
 */
export async function addSpreadWithPhoto(
  photoId: string,
  canvas: Canvas,
  fromSpreadId?: string,
): Promise<void> {
  const { project, update } = useProjectStore.getState();
  if (!project) return;
  const locked = project.spreads
    .find((s) => s.id === fromSpreadId)
    ?.frames.some((f) => f.photoId === photoId && f.locked);
  if (locked) return useEditorStore.getState().showNotice(strings.frame.locked);
  const id = crypto.randomUUID();
  const withNew = (p: Project): Project => settleEnds(p, addSpread(p, p.spreads.length, id), canvas);
  const next = withNew(project);
  const photos = gridPhotos(next, id, photoId);
  const best = photos && (await findBest(photos, gridContext(next, canvas, id), undefined));
  if (!best) return;
  const place = (p: Project): Project => applyCandidate(p, id, best);
  update((p) =>
    fromSpreadId ? movePhoto(withNew(p), photoId, fromSpreadId, id, canvas, place) : place(withNew(p)),
  );
  revealPhoto(photoId, id);
}

/** Deletes the open spread; the next one (or the new last one) opens. */
export function deleteCurrentSpread(canvas: Canvas): void {
  const spread = openSpread();
  if (!spread || albumOnly()) return;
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
  if (!spread || !project || albumOnly()) return;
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
  // On a carousel, on the slide in the middle of the view.
  const safe =
    slideUnder(project, canvas, canvasView.middle?.() ?? 0)?.safe ??
    guidesFor(canvas, project.settings, spreadSide(project, spread.id)).safe;
  // The default font where it is installed, otherwise the first installed one.
  const { loaded, installed, families } = useFonts.getState();
  const fontFamily =
    !loaded || installed.has(DEFAULT_TEXT.fontFamily) ? DEFAULT_TEXT.fontFamily : families[0];
  useProjectStore
    .getState()
    .update((p) => addTextBox(p, spread.id, safe, id, fontFamily ? { fontFamily } : {}));
  useEditorStore.getState().selectText(id);
}
