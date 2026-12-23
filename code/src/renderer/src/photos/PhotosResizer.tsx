import { useState, type JSX, type PointerEvent as ReactPointerEvent } from 'react';
import { strings } from '@shared/strings';
import { tokenPx } from '../lib/tokens';
import { useBrowserStore } from './browserStore';

const KEY_STEP = 24;

/**
 * Top edge of the photos under the spreads: drag it to give the spreads more or less room. The
 * photos can shrink to their toolbar; a double-click brings the usual split back.
 */
export function PhotosResizer(): JSX.Element {
  const [dragging, setDragging] = useState(false);
  const setHeight = useBrowserStore((s) => s.setDesignHeight);

  /** The height now and its limits, measured on the page. */
  const measure = (handle: HTMLElement): { height: number; min: number; max: number } => {
    const panel = handle.parentElement as HTMLElement;
    const above = panel.parentElement?.querySelector<HTMLElement>('.canvas-area');
    const height = panel.offsetHeight;
    const border = height - panel.clientHeight;
    const min = (panel.querySelector<HTMLElement>('.photo-toolbar')?.offsetHeight ?? 0) + border;
    const spare = (above?.offsetHeight ?? 0) - tokenPx('--size-canvas-min', 160);
    return { height, min, max: Math.max(min, height + spare) };
  };
  const clamp = (v: number, m: { min: number; max: number }): number =>
    Math.round(Math.min(m.max, Math.max(m.min, v)));

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>): void => {
    if (e.button !== 0) return;
    const from = measure(e.currentTarget);
    const startY = e.clientY;
    setDragging(true);
    const move = (ev: PointerEvent): void => setHeight(clamp(from.height + startY - ev.clientY, from));
    const end = (): void => {
      setDragging(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  return (
    <button
      className="photos-resizer"
      aria-label={strings.dock.resizePhotos}
      title={strings.dock.resizePhotos}
      data-dragging={dragging || undefined}
      data-testid="photos-resizer"
      // The photos move under the pointer while dragging; without this the browser would drag one of them.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={onPointerDown}
      onDoubleClick={() => setHeight(undefined)}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowUp' ? KEY_STEP : e.key === 'ArrowDown' ? -KEY_STEP : 0;
        if (!step) return;
        e.preventDefault();
        const now = measure(e.currentTarget);
        setHeight(clamp(now.height + step, now));
      }}
    />
  );
}
