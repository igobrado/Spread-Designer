import { useCallback, useMemo, useState, type JSX } from 'react';
import { printedSide } from '@shared/layout';
import type { Photo } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { tokenPx } from '../lib/tokens';
import { useProjectStore } from '../project/store';
import { useEditorStore } from '../editor/editorStore';
import { SpreadThumbPaper } from '../editor/SpreadThumbPaper';
import { Icon } from '../shell/Icon';
import { useBrowserStore } from './browserStore';
import { useImportStore } from './importStore';
import { PhotoCell } from './PhotoCell';
import { ClearFilters, PhotoCount, PhotoFilterFields, UsageTabs } from './PhotoFilters';
import { onGridDelete, RemovePhotosButton } from './RemovePhotos';
import { startImport } from './useImport';
import { usePhotoBrowser } from './usePhotoBrowser';
import { VirtualFlow } from './VirtualFlow';

const tl = strings.library;

/** A picture as wide as its photo; a panorama is capped so it cannot fill a row. */
const MAX_ASPECT = 3;

/** Library left panel: which photos (All / Unused / Used), filters, sort and camera clocks. */
export function LibraryPanel(props: { onCameraClocks(): void }): JSX.Element {
  const { photos, usage } = usePhotoBrowser();
  const counts = useMemo(() => {
    const used = photos.filter((p) => usage.get(p.id)).length;
    return { all: photos.length, unused: photos.length - used, used };
  }, [photos, usage]);
  return (
    <div className="panel-sections library-panel">
      <div className="filter-group">
        <h2 className="section-title">{tl.catalog}</h2>
        <UsageTabs counts={counts} layout="list" />
      </div>
      <PhotoFilterFields />
      <button className="button button-quiet" onClick={props.onCameraClocks}>
        <Icon name="clock" />
        {strings.photos.cameraClocks}
      </button>
    </div>
  );
}

/** Library centre: every photo large, in rows that fill the width (P4). */
export function PhotoLibrary(props: { onRemove(): void }): JSX.Element {
  const { photos, visible, usage, onCellClick } = usePhotoBrowser();
  const sort = useBrowserStore((s) => s.sort);
  const thumbSize = useBrowserStore((s) => s.thumbSize);
  const setThumbSize = useBrowserStore((s) => s.setThumbSize);
  const importing = useImportStore((s) => s.active);
  const [sizes] = useState(() => ({
    min: tokenPx('--size-thumb-min', 72),
    max: tokenPx('--size-thumb-max', 240),
    initial: tokenPx('--size-thumb', 160),
    gap: tokenPx('--space-3', 12),
    caption: tokenPx('--size-control-sm', 28),
  }));
  const height = thumbSize ?? sizes.initial;
  const widthOf = useCallback(
    (p: Photo) => height * Math.min(MAX_ASPECT, p.widthPx / Math.max(1, p.heightPx)),
    [height],
  );
  return (
    <div className="library">
      <div className="view-head">
        <div className="big-count">
          <PhotoCount total={photos.length} shown={visible.length} big />
          <span className="big-count-note">
            {sort === 'time' ? strings.photos.sortedByTime : strings.photos.sortedByName}
          </span>
        </div>
        <ClearFilters />
        <div className="view-head-end">
          <RemovePhotosButton visible={visible} onRemove={props.onRemove} />
          <input
            className="design-thumb-size"
            type="range"
            aria-label={strings.photos.thumbSize}
            title={strings.photos.thumbSize}
            min={sizes.min}
            max={sizes.max}
            step={4}
            value={height}
            onChange={(e) => setThumbSize(Number(e.target.value))}
          />
          <button
            className="button button-quiet"
            onClick={() => void startImport('files')}
            disabled={importing}
          >
            <Icon name="plus" />
            {strings.import.button}
          </button>
          <button
            className="button button-quiet"
            onClick={() => void startImport('folders')}
            disabled={importing}
          >
            <Icon name="folder" />
            {strings.import.folderButton}
          </button>
        </div>
      </div>
      {photos.length === 0 && !importing && (
        <div className="welcome">
          <p className="empty">{strings.empty.photos}</p>
          <div className="welcome-actions">
            <button className="button button-primary" onClick={() => void startImport('files')}>
              {strings.import.button}
            </button>
            <button className="button" onClick={() => void startImport('folders')}>
              {strings.import.folderButton}
            </button>
          </div>
        </div>
      )}
      {photos.length > 0 && visible.length === 0 && (
        <p className="empty library-empty">{strings.photos.noMatch}</p>
      )}
      {photos.length > 0 && (
        <VirtualFlow
          items={visible}
          rowHeight={height}
          widthOf={widthOf}
          gap={sizes.gap}
          captionHeight={sizes.caption}
          justify
          keyOf={(p) => p.id}
          renderCell={(p) => (
            <PhotoCell photo={p} uses={usage.get(p.id) ?? 0} caption onClick={onCellClick} />
          )}
          containerProps={{
            className: 'photo-grid',
            role: 'listbox',
            'aria-label': strings.panels.photos,
            'aria-multiselectable': true,
            'data-testid': 'photo-grid',
            onClick: () => useBrowserStore.getState().clearSelection(),
            tabIndex: 0,
            onKeyDown: onGridDelete(props.onRemove),
          }}
        />
      )}
    </div>
  );
}

function captured(photo: Photo): string {
  if (!photo.takenAt) return tl.none;
  const d = new Date(photo.takenAt);
  return Number.isNaN(d.getTime())
    ? photo.takenAt
    : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

/** Library right panel: the selected photo and where the album uses it. */
export function PhotoInfo(props: { canvas: { w: number; h: number } | undefined }): JSX.Element {
  const { canvas } = props;
  const project = useProjectStore((s) => s.project);
  const anchor = useBrowserStore((s) => s.anchor);
  const selected = useBrowserStore((s) => s.selected);
  const photos = useMemo(() => new Map(project?.photos.map((p) => [p.id, p])), [project?.photos]);
  const id = anchor && selected.has(anchor) ? anchor : [...selected][0];
  const photo = id ? photos.get(id) : undefined;
  if (!project || !photo) return <p className="empty panel-empty">{tl.noSelection}</p>;
  const spreads = project.spreads.flatMap((s, i) =>
    s.frames.some((f) => f.photoId === photo.id) ? [{ spread: s, i }] : [],
  );
  return (
    <div className="panel-sections" data-testid="photo-info">
      <section className="panel-section">
        <h2 className="crop-title" title={photo.path}>
          {fileName(photo.path)}
        </h2>
        <div className="info-preview">
          <img src={`sdimg://thumb/${photo.quickHash}`} alt="" draggable={false} />
        </div>
        <dl className="info-list">
          <dt>{tl.size}</dt>
          <dd>{tl.sizePx(photo.widthPx, photo.heightPx)}</dd>
          <dt>{tl.captured}</dt>
          <dd>{captured(photo)}</dd>
          <dt>{tl.camera}</dt>
          <dd>{photo.camera ?? tl.none}</dd>
          <dt>{tl.rating}</dt>
          <dd>{photo.rating ? '★'.repeat(photo.rating) : tl.none}</dd>
          <dt>{tl.label}</dt>
          <dd>{photo.color ? strings.photos.colors[photo.color] : tl.none}</dd>
        </dl>
      </section>
      <section className="panel-section">
        <h2 className="section-title">{tl.inAlbum}</h2>
        {spreads.length === 0 && <p className="hint">{tl.notUsed}</p>}
        {spreads.map(({ spread, i }) => (
          <button
            key={spread.id}
            className="info-spread"
            onClick={() => {
              useEditorStore.getState().setSpread(i);
              useEditorStore.getState().setModule('design');
            }}
          >
            {canvas && (
              <SpreadThumbPaper
                spread={spread}
                photos={photos}
                canvas={canvas}
                background={project.settings.background}
                side={printedSide(i, project.spreads.length, project.settings)}
              />
            )}
            {tl.spreads(String(i + 1))}
          </button>
        ))}
      </section>
    </div>
  );
}
