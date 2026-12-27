import { memo, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { lowDpiFrames } from '@shared/albumCheck';
import { stackOrder } from '@shared/freeEdit';
import { printedPages, printedSide, type Side } from '@shared/layout';
import type { Photo, Project, Spread } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { tokenPx } from '../lib/tokens';
import { Icon } from '../shell/Icon';
import { addPhotoToSpread, addSpreadAfterCurrent, addSpreadWithPhoto } from './commands';
import { useEditorStore } from './editorStore';
import { FramePicture } from './FramePicture';
import { PHOTO_DRAG_TYPE, SPREAD_DRAG_TYPE } from './gestures';
import { usePhotoDrop } from './usePhotoDrop';

const td = strings.dock;

/**
 * One spread as a small page under its number; the photos on it can be clicked, dragged to another
 * spread, and a photo dropped here is put on it.
 */
const PhotoGroup = memo(function PhotoGroup(props: {
  spread: Spread;
  index: number;
  pages: string;
  current: boolean;
  lowDpi: boolean;
  selectedFrameId: string | undefined;
  photos: ReadonlyMap<string, Photo>;
  canvas: { w: number; h: number };
  background: string;
  side: Side | undefined;
  height: number;
}): JSX.Element {
  const { spread, index, current, photos, canvas, side } = props;
  const drop = usePhotoDrop(
    (photoId, fromSpreadId) => void addPhotoToSpread(spread.id, photoId, canvas, { fromSpreadId }),
  );
  const k = props.height / canvas.h;
  const open = (): void => useEditorStore.getState().setSpread(index);
  return (
    <li className="photo-group" data-testid="photo-group" data-current={current || undefined} {...drop}>
      <button
        className="photo-group-head"
        aria-current={current || undefined}
        aria-label={strings.toolbar.spread(index + 1)}
        data-testid="spread-thumb"
        onClick={open}
      >
        <strong>{index + 1}</strong>
        {props.pages}
        {props.lowDpi && (
          <span className="spread-warning" title={strings.editor.lowDpi} data-testid="spread-low-dpi" />
        )}
      </button>
      <div
        className="strip-page"
        style={{
          width: canvas.w * k,
          height: props.height,
          background: spread.background ?? props.background,
        }}
      >
        {/* The paper between the photos; the number above is the same button for the keyboard. */}
        <button className="strip-page-open" tabIndex={-1} aria-hidden="true" onClick={open} />
        {stackOrder(spread.frames).map((f) => {
          const photo = f.photoId ? photos.get(f.photoId) : undefined;
          if (!photo) return null;
          const size = { w: f.rect.w * k, h: f.rect.h * k };
          return (
            <button
              key={f.id}
              className="photo-group-photo"
              aria-label={fileName(photo.path)}
              title={fileName(photo.path)}
              aria-pressed={f.id === props.selectedFrameId}
              data-testid="strip-photo"
              style={{ left: f.rect.x * k, top: f.rect.y * k, width: size.w, height: size.h }}
              onClick={() => useEditorStore.getState().openFrame(index, f.id)}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(PHOTO_DRAG_TYPE, photo.id);
                e.dataTransfer.setData(SPREAD_DRAG_TYPE, spread.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
            >
              <FramePicture frame={f} photo={photo} size={size} source="thumb" />
            </button>
          );
        })}
        {side && <span className={`blank-page blank-page-${side === 'left' ? 'right' : 'left'}`} />}
      </div>
    </li>
  );
});

/** The album's spreads as small pages in a row; click a number, a page or a photo to open its spread. */
export function SpreadStrip(props: { project: Project; canvas: { w: number; h: number } }): JSX.Element {
  const { project, canvas } = props;
  const current = useEditorStore((s) => s.spreadIndex);
  const selectedFrameId = useEditorStore((s) => s.selectedFrameId);
  const listRef = useRef<HTMLOListElement>(null);
  const [heights] = useState(() => ({
    page: tokenPx('--size-strip-page', 52),
    current: tokenPx('--size-strip-page-current', 78),
  }));
  const photos = useMemo(
    () => new Map<string, Photo>(project.photos.map((p) => [p.id, p])),
    [project.photos],
  );
  const low = useMemo(() => new Set(lowDpiFrames(project).map((f) => f.spreadIndex)), [project]);
  const count = project.spreads.length;
  const addDrop = usePhotoDrop((photoId, from) => void addSpreadWithPhoto(photoId, canvas, from));

  useEffect(() => {
    listRef.current?.children[current]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current]);

  return (
    <ol
      ref={listRef}
      className="spread-strip"
      aria-label={strings.panels.spreads}
      data-testid="panel-spreads"
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
      }}
    >
      {project.spreads.map((spread, i) => (
        <PhotoGroup
          key={spread.id}
          spread={spread}
          index={i}
          pages={td.pages(printedPages(i, count, project.settings))}
          current={i === current}
          lowDpi={low.has(i)}
          selectedFrameId={i === current ? selectedFrameId : undefined}
          photos={photos}
          canvas={canvas}
          background={project.settings.background}
          side={printedSide(i, count, project.settings)}
          height={i === current ? heights.current : heights.page}
        />
      ))}
      <li className="strip-add" data-testid="strip-add" title={td.addSpreadHint} {...addDrop}>
        <button className="button button-quiet" onClick={() => addSpreadAfterCurrent(canvas)}>
          <Icon name="plus" />
          {td.addSpread}
        </button>
      </li>
    </ol>
  );
}
