import { memo, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { lowDpiFrames } from '@shared/albumCheck';
import { printedPages } from '@shared/layout';
import type { Photo, Project, Spread } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { tokenPx } from '../lib/tokens';
import { Icon } from '../shell/Icon';
import { addPhotoToSpread, addSpreadAfterCurrent } from './commands';
import { useEditorStore } from './editorStore';
import { FramePicture } from './FramePicture';
import { PHOTO_DRAG_TYPE, SPREAD_DRAG_TYPE } from './gestures';

const td = strings.dock;

/** One spread's photos under its number; drop a photo here to put it on the spread. */
const PhotoGroup = memo(function PhotoGroup(props: {
  spread: Spread;
  index: number;
  pages: string;
  current: boolean;
  lowDpi: boolean;
  selectedFrameId: string | undefined;
  photos: ReadonlyMap<string, Photo>;
  canvas: { w: number; h: number };
  thumbHeight: number;
}): JSX.Element {
  const { spread, index, current, photos, canvas, thumbHeight } = props;
  const [over, setOver] = useState(false);
  return (
    <li
      className="photo-group"
      data-testid="photo-group"
      data-current={current || undefined}
      data-drop-target={over || undefined}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(PHOTO_DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = e.dataTransfer.types.includes(SPREAD_DRAG_TYPE) ? 'move' : 'copy';
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        const photoId = e.dataTransfer.getData(PHOTO_DRAG_TYPE);
        if (!photoId) return;
        e.preventDefault();
        const fromSpreadId = e.dataTransfer.getData(SPREAD_DRAG_TYPE) || undefined;
        void addPhotoToSpread(spread.id, photoId, canvas, { fromSpreadId });
      }}
    >
      <button
        className="photo-group-head"
        aria-current={current || undefined}
        aria-label={strings.toolbar.spread(index + 1)}
        data-testid="spread-thumb"
        onClick={() => useEditorStore.getState().setSpread(index)}
      >
        <strong>{index + 1}</strong>
        {props.pages}
        {props.lowDpi && (
          <span className="spread-warning" title={strings.editor.lowDpi} data-testid="spread-low-dpi" />
        )}
      </button>
      <div className="photo-group-photos">
        {spread.frames.map((f) => {
          const photo = f.photoId ? photos.get(f.photoId) : undefined;
          if (!photo) return null;
          const k = thumbHeight / f.rect.h;
          const size = { w: f.rect.w * k, h: thumbHeight };
          return (
            <button
              key={f.id}
              className="photo-group-photo"
              aria-label={fileName(photo.path)}
              title={fileName(photo.path)}
              aria-pressed={f.id === props.selectedFrameId}
              data-testid="strip-photo"
              style={{ width: size.w, height: size.h }}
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
      </div>
    </li>
  );
});

/** The album's photos in a row, grouped by spread; click a number or a photo to open its spread. */
export function SpreadStrip(props: { project: Project; canvas: { w: number; h: number } }): JSX.Element {
  const { project, canvas } = props;
  const current = useEditorStore((s) => s.spreadIndex);
  const selectedFrameId = useEditorStore((s) => s.selectedFrameId);
  const listRef = useRef<HTMLOListElement>(null);
  const [thumbHeight] = useState(() => tokenPx('--size-group-photo', 58));
  const photos = useMemo(
    () => new Map<string, Photo>(project.photos.map((p) => [p.id, p])),
    [project.photos],
  );
  const low = useMemo(() => new Set(lowDpiFrames(project).map((f) => f.spreadIndex)), [project]);
  const count = project.spreads.length;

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
          thumbHeight={thumbHeight}
        />
      ))}
      <li className="strip-add">
        <button className="button" onClick={() => addSpreadAfterCurrent(canvas)}>
          <Icon name="plus" />
          {td.addSpread}
        </button>
      </li>
    </ol>
  );
}
