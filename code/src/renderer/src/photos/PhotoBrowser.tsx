import { useCallback, useMemo, useState, type JSX, type MouseEvent } from 'react';
import type { Photo } from '@shared/model';
import { strings } from '@shared/strings';
import { revealPhoto } from '../editor/commands';
import { useEditorStore } from '../editor/editorStore';
import { tokenPx } from '../lib/tokens';
import { useProjectStore } from '../project/store';
import { Icon } from '../shell/Icon';
import { useBrowserStore } from './browserStore';
import { useImportStore } from './importStore';
import { PhotoCell } from './PhotoCell';
import { ClearFilters, FilterMenu, PhotoCount, UsageTabs } from './PhotoFilters';
import { PhotosResizer } from './PhotosResizer';
import { onGridDelete, RemovePhotosButton } from './RemovePhotos';
import { startImport } from './useImport';
import { usePhotoBrowser } from './usePhotoBrowser';
import { VirtualFlow } from './VirtualFlow';

/** Landscape photos are capped so one panorama cannot fill a row. */
const MAX_ASPECT = 2;

/** Every photo under the spreads in Design (P4): drag one onto a spread, click a used one to go to it. */
export function PhotoBrowser(props: { onRemove(): void }): JSX.Element {
  const { photos, visible, usage, onCellClick } = usePhotoBrowser();
  const importing = useImportStore((s) => s.active);
  const size = useBrowserStore((s) => s.designThumbSize);
  const panelHeight = useBrowserStore((s) => s.designHeight);
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const selectedFrameId = useEditorStore((s) => s.selectedFrameId);
  const spread = useProjectStore((s) => s.project?.spreads[spreadIndex]);
  const [sizes] = useState(() => ({
    min: tokenPx('--size-thumb-min', 72),
    max: tokenPx('--size-thumb-max', 240),
    initial: tokenPx('--size-design-thumb', 78),
    gap: tokenPx('--space-2', 8),
  }));
  const height = size ?? sizes.initial;
  const onSpread = useMemo(
    () => new Set(spread?.frames.flatMap((f) => (f.photoId ? [f.photoId] : [])) ?? []),
    [spread],
  );
  const activeId = spread?.frames.find((f) => f.id === selectedFrameId)?.photoId;
  const widthOf = useCallback(
    (p: Photo) => Math.round(height * Math.min(MAX_ASPECT, p.widthPx / Math.max(1, p.heightPx))),
    [height],
  );
  const counts = useMemo(() => {
    const used = photos.filter((p) => usage.get(p.id)).length;
    return { all: photos.length, unused: photos.length - used, used };
  }, [photos, usage]);
  const onClick = useCallback(
    (e: MouseEvent, id: string): void => {
      onCellClick(e, id);
      if (!e.shiftKey && !e.metaKey && !e.ctrlKey) revealPhoto(id);
    },
    [onCellClick],
  );

  return (
    <section
      className="photo-browser"
      aria-label={strings.panels.photos}
      data-testid="panel-photos"
      data-sized={panelHeight !== undefined || undefined}
      style={panelHeight === undefined ? undefined : { flexBasis: panelHeight }}
    >
      <PhotosResizer />
      <div className="photo-toolbar">
        {photos.length > 0 && (
          <>
            <UsageTabs counts={counts} layout="row" />
            <FilterMenu />
            <input
              className="design-thumb-size"
              type="range"
              aria-label={strings.photos.thumbSize}
              title={strings.photos.thumbSize}
              min={sizes.min}
              max={sizes.max}
              step={2}
              value={height}
              onChange={(e) => useBrowserStore.getState().setDesignThumbSize(Number(e.target.value))}
            />
            <PhotoCount total={photos.length} shown={visible.length} />
            <ClearFilters />
            <RemovePhotosButton visible={visible} onRemove={props.onRemove} />
          </>
        )}
        <span className="spacer" />
        <button
          className="button button-quiet"
          onClick={() => void startImport('files')}
          disabled={importing}
        >
          <Icon name="plus" />
          {strings.dock.importPhotos}
        </button>
        <button
          className="button button-quiet"
          onClick={() => void startImport('folders')}
          disabled={importing}
        >
          <Icon name="folder" />
          {strings.dock.importFolder}
        </button>
      </div>
      {photos.length === 0 && !importing && <p className="empty library-empty">{strings.empty.photos}</p>}
      {photos.length > 0 && visible.length === 0 && (
        <p className="empty library-empty">{strings.photos.noMatch}</p>
      )}
      {photos.length > 0 && (
        <VirtualFlow
          items={visible}
          rowHeight={height}
          widthOf={widthOf}
          gap={sizes.gap}
          keyOf={(p) => p.id}
          renderCell={(p) => (
            <PhotoCell
              photo={p}
              uses={usage.get(p.id) ?? 0}
              onSpread={onSpread.has(p.id)}
              active={p.id === activeId}
              onClick={onClick}
            />
          )}
          containerProps={{
            className: 'photo-flow',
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
    </section>
  );
}
