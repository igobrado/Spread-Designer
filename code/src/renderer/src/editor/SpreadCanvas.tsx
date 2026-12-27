import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from 'react';
import {
  HANDLES,
  resizeRect,
  setFrameRect,
  snapLines,
  snapMove,
  stackOrder,
  type Handle,
  type Snapped,
} from '@shared/freeEdit';
import { slidesOf } from '@shared/carousel';
import { guidesFor } from '@shared/guides';
import { layoutByRatios, moveDivider, photoPlacement, printedSide, type Divider } from '@shared/layout';
import type { Frame, Project, RectMm, Spread, TextBox } from '@shared/model';
import { removeTextBox, updateTextBox } from '@shared/text';
import {
  gridContext,
  gridParts,
  setFrameCrop,
  setGridTree,
  swapFrames,
  type GridPart,
} from '@shared/spreadEdit';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import { useActions } from '../shell/useActions';
import { isTyping } from '../lib/keys';
import { tokenPx } from '../lib/tokens';
import {
  addPhotoToSpread,
  addTextToSpread,
  cycleVariant,
  moveSelectedLayer,
  removeSelectedFrame,
  toggleSelectedLock,
  toggleSpreadMode,
} from './commands';
import { canvasView } from './canvasView';
import { useEditorStore } from './editorStore';
import { FrameView } from './FrameView';
import { newGestureKey, PHOTO_DRAG_TYPE, SPREAD_DRAG_TYPE } from './gestures';
import { GuidesView } from './GuidesView';
import { pickColourAt } from './eyedropper';
import { keepInView, scrollAxis, type Axis } from './scrollAxis';
import { SpreadPeek } from './SpreadPeek';
import { TextView } from './TextView';

/** What a resize handle changes: a free frame or a text box. */
interface Resizable {
  kind: 'frame' | 'text';
  id: string;
  rect: RectMm;
}

interface View {
  zoom: number;
  x: number;
  y: number;
  /** While true, the spread is refitted when the window or spread changes. */
  fit: boolean;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 20;
const STEP = 1.25;
/** Screen pixels the pointer must travel before a press on a frame becomes a drag. */
const DRAG_START = 4;
/** Wheel events closer together than this zoom a photo as one undo step. */
const WHEEL_BURST_MS = 400;
/** Space between spreads in the row, mm. */
const SPREAD_GAP = 24;
/** Spreads drawn on each side of the open one. */
const PEEKS = 2;

/**
 * The open spread between its neighbours, drawn in mm (1 CSS px = 1 mm before zoom). Pan and zoom only change one
 * transform on the stage, applied directly to the DOM, so they never re-render React (G4).
 */
export function SpreadCanvas(props: {
  project: Project;
  canvas: { w: number; h: number };
  index: number;
}): JSX.Element {
  const { project, canvas, index } = props;
  const spread = project.spreads[index];
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ zoom: 1, x: 0, y: 0, fit: true });

  const selectedFrameId = useEditorStore((s) => s.selectedFrameId);
  const cropFrameId = useEditorStore((s) => s.cropFrameId);
  const selectedTextId = useEditorStore((s) => s.selectedTextId);
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const eyedropper = useEditorStore((s) => s.eyedropper);
  const showGuides = useEditorStore((s) => s.guides);
  /** Frame being dragged, over another frame (swap) or another spread (move). */
  const [drag, setDrag] = useState<{
    source: string;
    target?: string | undefined;
    spread?: string | undefined;
  }>();
  /** Lines the dragged frame snapped to, drawn while dragging (E5). */
  const [snap, setSnap] = useState<Pick<Snapped, 'x' | 'y'>>();

  const count = project.spreads.length;
  /** Set when scrolling opened the next spread: the row stays where it is instead of refitting. */
  const keepView = useRef(false);
  const photos = useMemo(() => new Map(project.photos.map((p) => [p.id, p])), [project.photos]);

  const slides = slidesOf(project);
  const carousel = slides !== undefined;
  const guides = guidesFor(canvas, project.settings, printedSide(index, count, project.settings), slides);

  /** Screen pixels to mm at the current zoom. */
  const toMm = (px: number): number => px / view.current.zoom;

  const zoomPhoto = useCallback(
    (frameId: string, factor: number, merge: string) => {
      const { project: p, update } = useProjectStore.getState();
      const s = p?.spreads[index];
      const frame = s?.frames.find((f) => f.id === frameId);
      if (!s || !frame) return;
      update((proj) => setFrameCrop(proj, s.id, frameId, { ...frame.crop, zoom: frame.crop.zoom * factor }), {
        merge,
      });
    },
    [index],
  );

  const apply = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const v = view.current;
    stage.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`;
    stage.style.setProperty('--inv-zoom', String(1 / v.zoom));
    stage.dataset.zoom = v.zoom.toFixed(4);
  }, []);

  /** Size of the view the last time it was laid out, to see how much it grew. */
  const hostSize = useRef({ w: 0, h: 0 });
  const slideW = canvas.w / (slides ?? 1);
  /** Zoom that shows the whole spread in a view of `w` × `h`; of a carousel, one slide. */
  const fitZoom = useCallback(
    (w: number, h: number): number => {
      const pad = tokenPx('--space-6', 32);
      return Math.max(MIN_ZOOM, Math.min((w - 2 * pad) / slideW, (h - 2 * pad) / canvas.h));
    },
    [slideW, canvas.h],
  );

  const fit = useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const zoom = fitZoom(host.clientWidth, host.clientHeight);
    hostSize.current = { w: host.clientWidth, h: host.clientHeight };
    view.current = {
      zoom,
      // A carousel wider than the view starts at its first slide.
      x: Math.max((host.clientWidth - canvas.w * zoom) / 2, carousel ? tokenPx('--space-6', 32) : -Infinity),
      y: (host.clientHeight - canvas.h * zoom) / 2,
      fit: true,
    };
    apply();
  }, [apply, canvas.w, canvas.h, fitZoom, carousel]);

  const zoomAt = useCallback(
    (factor: number, px: number, py: number) => {
      const v = view.current;
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
      const k = zoom / v.zoom;
      view.current = { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k, fit: false };
      apply();
    },
    [apply],
  );

  const zoomCentre = useCallback(
    (factor: number): void => {
      const host = hostRef.current;
      if (host) zoomAt(factor, host.clientWidth / 2, host.clientHeight / 2);
    },
    [zoomAt],
  );

  useEffect(() => {
    canvasView.zoomIn = () => zoomCentre(STEP);
    canvasView.zoomOut = () => zoomCentre(1 / STEP);
    canvasView.fit = fit;
    canvasView.middle = () => {
      const v = view.current;
      return ((hostRef.current?.clientWidth ?? 0) / 2 - v.x) / v.zoom;
    };
    return () => {
      delete canvasView.zoomIn;
      delete canvasView.zoomOut;
      delete canvasView.fit;
      delete canvasView.middle;
    };
  }, [fit, zoomCentre]);

  useActions({
    'view.zoomIn': () => zoomCentre(STEP),
    'view.zoomOut': () => zoomCentre(1 / STEP),
    'view.zoomFit': fit,
    'layout.nextVariant': () => void cycleVariant(1, canvas),
    'layout.prevVariant': () => void cycleVariant(-1, canvas),
    'spread.toggleMode': () => void toggleSpreadMode(canvas),
    'frame.bringForward': () => moveSelectedLayer(1),
    'frame.sendBackward': () => moveSelectedLayer(-1),
    'frame.lock': toggleSelectedLock,
    'text.add': () => addTextToSpread(canvas),
  });

  /** The view got more or less room: a fitted spread fits again, any other view scales with it. */
  const onResize = useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const old = hostSize.current;
    if (view.current.fit || !old.w || !old.h) return fit();
    const now = { w: host.clientWidth, h: host.clientHeight };
    if (!now.w || !now.h) return;
    hostSize.current = now;
    const v = view.current;
    const wanted = (v.zoom * fitZoom(now.w, now.h)) / fitZoom(old.w, old.h);
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, wanted));
    // What was in the middle stays in the middle.
    const k = zoom / v.zoom;
    view.current = {
      zoom,
      x: now.w / 2 - (old.w / 2 - v.x) * k,
      y: now.h / 2 - (old.h / 2 - v.y) * k,
      fit: false,
    };
    apply();
  }, [apply, fit, fitZoom]);

  // Fit when the spread opens; follow the size of the view after that. A carousel that gets or
  // loses a slide stays where it was scrolled to.
  const fitted = useRef<string>(undefined);
  const spreadId = spread?.id;
  useLayoutEffect(() => {
    const resized = carousel && fitted.current === spreadId && !view.current.fit;
    if (keepView.current || resized) apply();
    else fit();
    keepView.current = false;
    fitted.current = spreadId;
  }, [apply, fit, index, carousel, spreadId]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(onResize);
    observer.observe(host);
    return () => observer.disconnect();
  }, [onResize]);

  /** Axis of the scroll gesture under way and the time of its last event. */
  const scroll = useRef<{ axis?: Axis; at: number }>({ at: 0 });
  /**
   * Scrolls along the row of spreads, or up and down a spread taller than the view, never both at
   * once. The spread that reaches the middle of the view opens.
   */
  const scrollBy = useCallback(
    (dx: number, dy: number, time: number): void => {
      const host = hostRef.current;
      if (!host) return;
      const v = view.current;
      const { axis: last, at: lastAt } = scroll.current;
      const axis = scrollAxis(time - lastAt > WHEEL_BURST_MS ? undefined : last, dx, dy);
      scroll.current = { axis, at: time };
      const height = canvas.h * v.zoom;
      // While the whole height is in view there is nothing to scroll up or down: move along the row.
      const along = axis === 'x' ? dx : height <= host.clientHeight ? dy : 0;
      const down = axis === 'y' && height > host.clientHeight ? dy : 0;
      const middle = host.clientWidth / 2;
      const pitch = canvas.w + SPREAD_GAP;
      const first = -index * pitch;
      const end = (count - 1 - index) * pitch + canvas.w;
      const at = Math.min(end, Math.max(first, (middle - v.x + along) / v.zoom));
      const step = at > canvas.w + SPREAD_GAP / 2 ? 1 : at < -SPREAD_GAP / 2 ? -1 : 0;
      view.current = {
        ...v,
        x: middle - (at - step * pitch) * v.zoom,
        y: keepInView(v.y - down, height, host.clientHeight, tokenPx('--space-6', 32)),
        fit: false,
      };
      if (step === 0) return apply();
      keepView.current = true;
      useEditorStore.getState().setSpread(index + step);
    },
    [apply, canvas.h, canvas.w, count, index],
  );

  // Wheel: scroll the row of spreads. Ctrl/⌘ + wheel or a trackpad pinch: zoom the selected photo in
  // its frame, or the spread around the pointer when no photo is selected.
  // Not passive, so the page itself never scrolls or zooms.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const hasPhoto = (id: string | undefined): boolean =>
      Boolean(
        id &&
        useProjectStore.getState().project?.spreads[index]?.frames.some((f) => f.id === id && f.photoId),
      );
    let wheelKey = '';
    let wheelAt = 0;
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const box = host.getBoundingClientRect();
      // While a photo is being cropped, scrolling over it zooms the photo in its frame (E4).
      const { cropFrameId: cropId, selectedFrameId: selectedId } = useEditorStore.getState();
      const zooming = e.ctrlKey || e.metaKey;
      const overCropped =
        cropId && e.target instanceof Element && e.target.closest(`[data-frame-id="${cropId}"]`);
      const photoFrame = zooming && hasPhoto(selectedId) ? selectedId : overCropped ? cropId : undefined;
      if (photoFrame) {
        if (e.timeStamp - wheelAt > WHEEL_BURST_MS) wheelKey = newGestureKey('wheel');
        wheelAt = e.timeStamp;
        zoomPhoto(photoFrame, Math.exp(-(e.deltaY || e.deltaX) * 0.002), wheelKey);
        return;
      }
      if (zooming) {
        zoomAt(Math.exp(-e.deltaY * 0.002), e.clientX - box.left, e.clientY - box.top);
      } else {
        scrollBy(e.deltaX, e.deltaY, e.timeStamp);
      }
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [index, scrollBy, zoomAt, zoomPhoto]);

  // Middle button or Space + drag pans. Esc leaves cropping, then the selection; Delete removes;
  // ← and → open the spread beside this one.
  const space = useRef(false);
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (e.code === 'Space' && !isTyping(e.target)) space.current = true;
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const editor = useEditorStore.getState();
      if (e.key === 'Escape' && editor.eyedropper) {
        editor.setEyedropper(undefined);
      } else if (e.key === 'Escape' || e.key === 'Enter') {
        if (editor.cropFrameId) editor.setCropFrame(undefined);
        else if (e.key === 'Escape') {
          editor.selectFrame(undefined);
          editor.selectText(undefined);
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && editor.selectedFrameId) {
        e.preventDefault();
        removeSelectedFrame(canvas);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && editor.selectedTextId) {
        e.preventDefault();
        const textId = editor.selectedTextId;
        const spreadId = useProjectStore.getState().project?.spreads[editor.spreadIndex]?.id;
        if (spreadId) useProjectStore.getState().update((p) => removeTextBox(p, spreadId, textId));
        editor.selectText(undefined);
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey) {
        // While cropping, the arrows belong to the photo; in a dialog, to the dialog.
        if (e.defaultPrevented || editor.cropFrameId || document.querySelector('[role="dialog"]')) return;
        e.preventDefault();
        editor.step(e.key === 'ArrowLeft' ? -1 : 1, count);
      }
    };
    const up = (e: KeyboardEvent): void => {
      if (e.code === 'Space') space.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [canvas, count]);

  const onPointerDown = (e: React.PointerEvent): void => {
    if (e.button === 0 && !space.current) {
      // A press on the empty canvas or paper clears the selection (and cancels the eyedropper).
      const editor = useEditorStore.getState();
      editor.selectFrame(undefined);
      editor.selectText(undefined);
      editor.setEyedropper(undefined);
      return;
    }
    if (e.button !== 1 && !(e.button === 0 && space.current)) return;
    e.preventDefault();
    const host = e.currentTarget as HTMLElement;
    host.setPointerCapture(e.pointerId);
    let lastX = e.clientX;
    let lastY = e.clientY;
    const move = (ev: PointerEvent): void => {
      const v = view.current;
      view.current = { ...v, x: v.x + ev.clientX - lastX, y: v.y + ev.clientY - lastY, fit: false };
      lastX = ev.clientX;
      lastY = ev.clientY;
      apply();
    };
    const end = (): void => {
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerup', end);
      host.removeEventListener('pointercancel', end);
    };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
  };

  /** Press on a frame: select it; drag pans the photo while cropping, otherwise swaps on drop (E2, E4). */
  const onFramePointerDown = (e: React.PointerEvent, frame: Frame): void => {
    if (e.button !== 0 || space.current || !spread) return;
    e.stopPropagation();
    const editor = useEditorStore.getState();
    if (editor.eyedropper) {
      // Eyedropper (T2): the colour of the preview pixel under the pointer.
      const photo = frame.photoId ? project.photos.find((p) => p.id === frame.photoId) : undefined;
      const paper = (e.currentTarget as HTMLElement).closest('.spread-paper')?.getBoundingClientRect();
      if (photo && paper) {
        const at = { x: toMm(e.clientX - paper.left), y: toMm(e.clientY - paper.top) };
        void pickColourAt(photo, frame, at, editor.eyedropper);
      }
      editor.setEyedropper(undefined);
      return;
    }
    editor.selectFrame(frame.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const merge = newGestureKey('frame');
    const photo = frame.photoId ? project.photos.find((p) => p.id === frame.photoId) : undefined;
    const cropping = editor.cropFrameId === frame.id && photo;
    let dragging = false;
    let target: string | undefined;
    let targetSpread: string | undefined;
    const lines = snapLines(spread, frame.id, guides);

    const move = (ev: PointerEvent): void => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (cropping) {
        // Screen movement in the photo's own axes, as a share of the drawn photo.
        const place = photoPlacement(photo, frame.rect, frame.crop);
        const a = (-frame.crop.rotation * Math.PI) / 180;
        const ix = toMm(dx * Math.cos(a) - dy * Math.sin(a));
        const iy = toMm(dx * Math.sin(a) + dy * Math.cos(a));
        const crop = {
          ...frame.crop,
          cx: frame.crop.cx - ix / place.width,
          cy: frame.crop.cy - iy / place.height,
        };
        useProjectStore.getState().update((p) => setFrameCrop(p, spread.id, frame.id, crop), { merge });
        return;
      }
      if (!dragging && Math.hypot(dx, dy) < DRAG_START) return;
      dragging = true;
      if (spread.mode === 'free') {
        // Free mode: the frame follows the pointer and snaps; Alt moves it freely (E5).
        if (frame.locked) return;
        const raw = { ...frame.rect, x: frame.rect.x + toMm(dx), y: frame.rect.y + toMm(dy) };
        const snapped = ev.altKey ? { rect: raw } : snapMove(raw, lines);
        setSnap({ x: snapped.x, y: snapped.y });
        useProjectStore
          .getState()
          .update((p) => setFrameRect(p, spread.id, frame.id, snapped.rect), { merge });
        return;
      }
      const over = document.elementFromPoint(ev.clientX, ev.clientY);
      const id = over?.closest<HTMLElement>('[data-frame-id]')?.dataset.frameId;
      target = id && id !== frame.id ? id : undefined;
      targetSpread = over?.closest<HTMLElement>('[data-peek-id]')?.dataset.peekId;
      setDrag({ source: frame.id, target, spread: targetSpread });
    };
    const end = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', cancel);
      setDrag(undefined);
      setSnap(undefined);
      if (dragging && target) {
        const other = target;
        useProjectStore
          .getState()
          .update((p) => swapFrames(p, spread.id, frame.id, other, gridContext(p, canvas, spread.id)));
      } else if (dragging && targetSpread && frame.photoId) {
        void addPhotoToSpread(targetSpread, frame.photoId, canvas, { fromSpreadId: spread.id });
      }
    };
    const cancel = (): void => {
      target = undefined;
      targetSpread = undefined;
      end();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', cancel);
  };

  /** Drag a divider: the two neighbours change size, gaps stay equal (E3). One drag is one undo step. */
  const onDividerPointerDown = (e: React.PointerEvent, part: GridPart, d: Divider): void => {
    if (e.button !== 0 || space.current || !spread) return;
    e.stopPropagation();
    const gap = project.settings.gapMm;
    const start = d.dir === 'row' ? e.clientX : e.clientY;
    const merge = newGestureKey('divider');
    const move = (ev: PointerEvent): void => {
      const delta = toMm((d.dir === 'row' ? ev.clientX : ev.clientY) - start);
      const tree = moveDivider(part.tree, part.box, gap, d.path, d.index, delta);
      useProjectStore
        .getState()
        .update((p) => setGridTree(p, spread.id, tree, part.box, gap, part.path), { merge });
    };
    const end = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  /** Moves a free frame or a text box to `rect`, as part of the gesture `merge`. */
  const placeItem = (item: Resizable, rect: RectMm, merge: string): void => {
    if (!spread) return;
    useProjectStore
      .getState()
      .update(
        (p) =>
          item.kind === 'frame'
            ? setFrameRect(p, spread.id, item.id, rect)
            : updateTextBox(p, spread.id, item.id, { rect }),
        { merge },
      );
  };

  /** Drag a resize handle of a free frame or a text box; only the moving edges snap (E5, T1). */
  const onHandlePointerDown = (e: React.PointerEvent, item: Resizable, handle: Handle): void => {
    if (e.button !== 0 || space.current || !spread) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const merge = newGestureKey('resize');
    const lines = snapLines(spread, item.id, guides);
    const move = (ev: PointerEvent): void => {
      const dx = toMm(ev.clientX - startX);
      const dy = toMm(ev.clientY - startY);
      const snapped = resizeRect(item.rect, handle, dx, dy, ev.altKey ? { x: [], y: [] } : lines);
      setSnap({ x: snapped.x, y: snapped.y });
      placeItem(item, snapped.rect, merge);
    };
    const end = (): void => {
      setSnap(undefined);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  /** Press on a text box: select it; drag moves it with snapping (T1). */
  const onTextPointerDown = (e: React.PointerEvent, text: TextBox): void => {
    if (e.button !== 0 || space.current || !spread) return;
    e.stopPropagation();
    useEditorStore.getState().selectText(text.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const merge = newGestureKey('text');
    const lines = snapLines(spread, text.id, guides);
    let dragging = false;
    const move = (ev: PointerEvent): void => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) < DRAG_START) return;
      dragging = true;
      const raw = { ...text.rect, x: text.rect.x + toMm(dx), y: text.rect.y + toMm(dy) };
      const snapped = ev.altKey ? { rect: raw } : snapMove(raw, lines);
      setSnap({ x: snapped.x, y: snapped.y });
      placeItem({ kind: 'text', id: text.id, rect: text.rect }, snapped.rect, merge);
    };
    const end = (): void => {
      setSnap(undefined);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  if (!spread) return <div ref={hostRef} className="spread-host" />;
  const frames = stackOrder(spread.frames);
  const selected = spread.frames.find((f) => f.id === selectedFrameId);
  const selectedText = spread.texts.find((t) => t.id === selectedTextId);
  const resizable: Resizable | undefined =
    selectedText && editingTextId !== selectedText.id
      ? { kind: 'text', id: selectedText.id, rect: selectedText.rect }
      : spread.mode === 'free' && selected && !selected.locked && cropFrameId !== selected.id
        ? { kind: 'frame', id: selected.id, rect: selected.rect }
        : undefined;
  const peeks = project.spreads.flatMap((_, i) => (i !== index && Math.abs(i - index) <= PEEKS ? [i] : []));
  /** The spread under a dragged photo: the open one or a neighbour. */
  const dropSpread = (e: React.DragEvent): { id: string; el: HTMLElement } | undefined => {
    const el = e.target instanceof Element && e.target.closest<HTMLElement>('.spread-paper, [data-peek-id]');
    return el ? { id: el.dataset.peekId ?? spread.id, el } : undefined;
  };
  const dividers = gridParts(spread).flatMap((part) =>
    layoutByRatios(part.tree, part.box, project.settings.gapMm).dividers.map((d) => ({ part, d })),
  );

  return (
    <div
      ref={hostRef}
      className="spread-host"
      data-testid="spread-host"
      data-eyedropper={eyedropper}
      onPointerDown={onPointerDown}
      onClick={(e) => {
        const peek = e.target instanceof Element && e.target.closest<HTMLElement>('[data-peek-index]');
        if (peek && !space.current) useEditorStore.getState().setSpread(Number(peek.dataset.peekIndex));
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(PHOTO_DRAG_TYPE) || !dropSpread(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = e.dataTransfer.types.includes(SPREAD_DRAG_TYPE) ? 'move' : 'copy';
      }}
      onDrop={(e) => {
        const photoId = e.dataTransfer.getData(PHOTO_DRAG_TYPE);
        const over = dropSpread(e);
        if (!photoId || !over) return;
        e.preventDefault();
        const paper = over.el.getBoundingClientRect();
        const at = { x: toMm(e.clientX - paper.left), y: toMm(e.clientY - paper.top) };
        const fromSpreadId = e.dataTransfer.getData(SPREAD_DRAG_TYPE) || undefined;
        void addPhotoToSpread(over.id, photoId, canvas, { at, fromSpreadId });
      }}
    >
      <div ref={stageRef} className="spread-stage" data-testid="spread-stage">
        {peeks.map((i) => {
          const s = project.spreads[i] as Spread;
          return (
            <SpreadPeek
              key={s.id}
              spread={s}
              index={i}
              x={(i - index) * (canvas.w + SPREAD_GAP)}
              photos={photos}
              canvas={canvas}
              background={project.settings.background}
              side={printedSide(i, count, project.settings)}
              dropTarget={drag?.spread === s.id}
            />
          );
        })}
        <div
          className="spread-paper"
          data-testid="spread"
          data-mode={spread.mode}
          style={{
            width: canvas.w,
            height: canvas.h,
            background: spread.background ?? project.settings.background,
          }}
        >
          {frames.map((f) => (
            <FrameView
              key={f.id}
              frame={f}
              photo={f.photoId ? photos.get(f.photoId) : undefined}
              state={{
                selected: f.id === selectedFrameId,
                cropping: f.id === cropFrameId,
                dropTarget: f.id === drag?.target,
                dragging: f.id === drag?.source,
                locked: f.locked,
              }}
              onPointerDown={onFramePointerDown}
              onDoubleClick={(frame) => frame.photoId && useEditorStore.getState().setCropFrame(frame.id)}
            />
          ))}
          {dividers.map(({ part, d }) => (
            <div
              key={`${[...part.path, ...d.path].join('.')}:${d.index}`}
              className={`divider divider-${d.dir}`}
              data-testid="divider"
              title={strings.editor.divider}
              style={
                d.dir === 'row'
                  ? { left: d.rect.x + d.rect.w / 2, top: d.rect.y, height: d.rect.h }
                  : { left: d.rect.x, top: d.rect.y + d.rect.h / 2, width: d.rect.w }
              }
              onPointerDown={(e) => onDividerPointerDown(e, part, d)}
            />
          ))}
          {spread.texts.map((t) => (
            <TextView
              key={t.id}
              box={t}
              selected={t.id === selectedTextId}
              editing={t.id === editingTextId}
              onPointerDown={onTextPointerDown}
              onDoubleClick={(box) => useEditorStore.getState().setEditingText(box.id)}
              onCommit={(box, text) => {
                useEditorStore.getState().setEditingText(undefined);
                useProjectStore.getState().update((p) => updateTextBox(p, spread.id, box.id, { text }));
              }}
            />
          ))}
          {guides.blank && (
            <div
              className={`blank-page blank-page-${guides.blank.x === 0 ? 'left' : 'right'}`}
              data-testid="blank-page"
            >
              <span className="blank-page-label">{strings.editor.blankPage}</span>
            </div>
          )}
          {resizable &&
            HANDLES.map((h) => (
              <div
                key={h}
                className={`handle handle-${h}`}
                data-testid="resize-handle"
                data-handle={h}
                style={{
                  left:
                    resizable.rect.x +
                    (h.includes('w') ? 0 : h.includes('e') ? resizable.rect.w : resizable.rect.w / 2),
                  top:
                    resizable.rect.y +
                    (h.includes('n') ? 0 : h.includes('s') ? resizable.rect.h : resizable.rect.h / 2),
                }}
                onPointerDown={(e) => onHandlePointerDown(e, resizable, h)}
              />
            ))}
          {snap?.x !== undefined && (
            <div
              className="snap-line snap-line-x"
              data-testid="snap-line"
              style={{ left: snap.x, height: canvas.h }}
            />
          )}
          {snap?.y !== undefined && (
            <div
              className="snap-line snap-line-y"
              data-testid="snap-line"
              style={{ top: snap.y, width: canvas.w }}
            />
          )}
        </div>
        {showGuides && <GuidesView guides={guides} />}
      </div>
    </div>
  );
}
