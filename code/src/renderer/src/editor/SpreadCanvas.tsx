import { useCallback, useEffect, useLayoutEffect, useRef, type JSX } from 'react';
import { guidesFor } from '@shared/guides';
import type { Project } from '@shared/model';
import { useActions } from '../shell/useActions';
import { tokenPx } from '../lib/tokens';
import { FrameView } from './FrameView';
import { GuidesView } from './GuidesView';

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

/**
 * The open spread, drawn in mm (1 CSS px = 1 mm before zoom). Pan and zoom only change one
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

  const apply = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const v = view.current;
    stage.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`;
    stage.style.setProperty('--inv-zoom', String(1 / v.zoom));
    stage.dataset.zoom = v.zoom.toFixed(4);
  }, []);

  const fit = useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const pad = tokenPx('--space-6', 32);
    const zoom = Math.min((host.clientWidth - 2 * pad) / canvas.w, (host.clientHeight - 2 * pad) / canvas.h);
    view.current = {
      zoom,
      x: (host.clientWidth - canvas.w * zoom) / 2,
      y: (host.clientHeight - canvas.h * zoom) / 2,
      fit: true,
    };
    apply();
  }, [apply, canvas.w, canvas.h]);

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

  const zoomCentre = (factor: number): void => {
    const host = hostRef.current;
    if (host) zoomAt(factor, host.clientWidth / 2, host.clientHeight / 2);
  };

  useActions({
    'view.zoomIn': () => zoomCentre(STEP),
    'view.zoomOut': () => zoomCentre(1 / STEP),
    'view.zoomFit': fit,
  });

  // Fit when the spread opens and whenever the window resizes, until the user zooms.
  useLayoutEffect(fit, [fit, index]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(() => view.current.fit && fit());
    observer.observe(host);
    return () => observer.disconnect();
  }, [fit]);

  // Wheel: pan; Ctrl/⌘ + wheel or a trackpad pinch: zoom around the pointer. Not passive, so the
  // page itself never scrolls or zooms.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const box = host.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        zoomAt(Math.exp(-e.deltaY * 0.002), e.clientX - box.left, e.clientY - box.top);
      } else {
        const v = view.current;
        view.current = { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY, fit: false };
        apply();
      }
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [apply, zoomAt]);

  // Middle button or Space + drag pans.
  const space = useRef(false);
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) space.current = true;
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
  }, []);

  const onPointerDown = (e: React.PointerEvent): void => {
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

  if (!spread) return <div ref={hostRef} className="spread-host" />;
  const photos = new Map(project.photos.map((p) => [p.id, p]));
  const frames = [...spread.frames].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));

  return (
    <div ref={hostRef} className="spread-host" data-testid="spread-host" onPointerDown={onPointerDown}>
      <div ref={stageRef} className="spread-stage" data-testid="spread-stage">
        <div
          className="spread-paper"
          data-testid="spread"
          style={{
            width: canvas.w,
            height: canvas.h,
            background: spread.background ?? project.settings.background,
          }}
        >
          {frames.map((f) => (
            <FrameView key={f.id} frame={f} photo={f.photoId ? photos.get(f.photoId) : undefined} />
          ))}
        </div>
        <GuidesView guides={guidesFor(canvas, project.settings)} />
      </div>
    </div>
  );
}
