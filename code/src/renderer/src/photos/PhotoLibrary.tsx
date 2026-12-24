import { useMemo, useState, type JSX } from 'react';
import type { Photo } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { tokenPx } from '../lib/tokens';
import { useProjectStore } from '../project/store';
import { useEditorStore } from '../editor/editorStore';
import { useBrowserStore } from './browserStore';
import { useImportStore } from './importStore';
import { PhotoCell } from './PhotoCell';
import { PhotoFilters, UsageTabs } from './PhotoFilters';
import { startImport } from './useImport';
import { usePhotoBrowser } from './usePhotoBrowser';
import { VirtualGrid } from './VirtualGrid';

const tl = strings.library;

/** Library left panel: which photos (All / Unused / Used), filters, import and camera clocks. */
export function LibraryPanel(props: { onCameraClocks(): void }): JSX.Element {
  const { photos, visible, usage } = usePhotoBrowser();
  const importing = useImportStore((s) => s.active);
  const counts = useMemo(() => {
    const used = photos.filter((p) => usage.get(p.id)).length;
    return { all: photos.length, unused: photos.length - used, used };
  }, [photos, usage]);
  return (
    <div className="panel-sections">
      <section className="panel-section">
        <h2 className="section-title">{tl.catalog}</h2>
        <UsageTabs counts={counts} />
        <button className="button" onClick={() => void startImport('files')} disabled={importing}>
          {strings.import.button}
        </button>
        <button className="button" onClick={() => void startImport('folders')} disabled={importing}>
          {strings.import.folderButton}
        </button>
      </section>
      <section className="panel-section">
        <h2 className="section-title">{strings.panels.filters}</h2>
        <PhotoFilters
          layout="panel"
          total={photos.length}
          shown={visible.length}
          onCameraClocks={props.onCameraClocks}
        />
      </section>
    </div>
  );
}

/** Library centre: every photo large, in a virtualized grid (P4). */
export function PhotoLibrary(): JSX.Element {
  const { photos, visible, usage, onCellClick } = usePhotoBrowser();
  const thumbSize = useBrowserStore((s) => s.thumbSize);
  const setThumbSize = useBrowserStore((s) => s.setThumbSize);
  const importing = useImportStore((s) => s.active);
  const [sizes] = useState(() => ({
    min: tokenPx('--size-thumb-min', 72),
    max: tokenPx('--size-thumb-max', 240),
    initial: tokenPx('--size-thumb', 120),
    gap: tokenPx('--space-2', 8),
  }));
  return (
    <div className="library">
      <div className="view-toolbar">
        <span className="view-title">{strings.panels.photos}</span>
        <span className="spacer" />
        <input
          className="thumb-size"
          type="range"
          aria-label={strings.photos.thumbSize}
          title={strings.photos.thumbSize}
          min={sizes.min}
          max={sizes.max}
          step={4}
          value={thumbSize ?? sizes.initial}
          onChange={(e) => setThumbSize(Number(e.target.value))}
        />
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
        <VirtualGrid
          items={visible}
          cellSize={thumbSize ?? sizes.initial}
          gap={sizes.gap}
          keyOf={(p) => p.id}
          renderCell={(p) => <PhotoCell photo={p} uses={usage.get(p.id) ?? 0} onClick={onCellClick} />}
          containerProps={{
            className: 'photo-grid',
            role: 'listbox',
            'aria-label': strings.panels.photos,
            'aria-multiselectable': true,
            'data-testid': 'photo-grid',
            onClick: () => useBrowserStore.getState().clearSelection(),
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
export function PhotoInfo(): JSX.Element {
  const project = useProjectStore((s) => s.project);
  const anchor = useBrowserStore((s) => s.anchor);
  const selected = useBrowserStore((s) => s.selected);
  const id = anchor && selected.has(anchor) ? anchor : [...selected][0];
  const photo = id ? project?.photos.find((p) => p.id === id) : undefined;
  if (!project || !photo) return <p className="empty panel-empty">{tl.noSelection}</p>;
  const spreads = project.spreads.flatMap((s, i) =>
    s.frames.some((f) => f.photoId === photo.id) ? [i] : [],
  );
  return (
    <section className="panel-section" data-testid="photo-info">
      <h2 className="section-title">{strings.panels.info}</h2>
      <div className="info-preview">
        <img src={`sdimg://thumb/${photo.quickHash}`} alt="" draggable={false} />
      </div>
      <dl className="info-list">
        <dt>{tl.file}</dt>
        <dd title={photo.path}>{fileName(photo.path)}</dd>
        <dt>{tl.size}</dt>
        <dd>{tl.sizePx(photo.widthPx, photo.heightPx)}</dd>
        <dt>{tl.captured}</dt>
        <dd>{captured(photo)}</dd>
        <dt>{tl.camera}</dt>
        <dd>{photo.camera ?? tl.none}</dd>
        <dt>{tl.rating}</dt>
        <dd className="info-rating">{photo.rating ? '★'.repeat(photo.rating) : tl.none}</dd>
        <dt>{tl.label}</dt>
        <dd>{photo.color ? strings.photos.colors[photo.color] : tl.none}</dd>
        <dt>{tl.inAlbum}</dt>
        <dd>
          {spreads.length === 0
            ? tl.notUsed
            : spreads.map((i) => (
                <button
                  key={i}
                  className="link-button info-spread"
                  onClick={() => {
                    useEditorStore.getState().setSpread(i);
                    useEditorStore.getState().setModule('design');
                  }}
                >
                  {tl.spreads(String(i + 1))}
                </button>
              ))}
        </dd>
      </dl>
    </section>
  );
}
