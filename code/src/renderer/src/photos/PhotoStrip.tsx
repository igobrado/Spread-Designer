import { useCallback, useMemo, useState, type JSX } from 'react';
import type { Photo } from '@shared/model';
import { strings } from '@shared/strings';
import { useEditorStore } from '../editor/editorStore';
import { tokenPx } from '../lib/tokens';
import { useProjectStore } from '../project/store';
import { Icon } from '../shell/Icon';
import { useBrowserStore } from './browserStore';
import { useImportStore } from './importStore';
import { PhotoCell } from './PhotoCell';
import { PhotoFilters, UsageTabs } from './PhotoFilters';
import { startImport } from './useImport';
import { usePhotoBrowser } from './usePhotoBrowser';
import { VirtualRow } from './VirtualRow';

/** Landscape photos are capped so one panorama cannot fill the strip. */
const MAX_ASPECT = 2;

/** Photos under the spreads, in capture order like the spreads above them (SmartAlbums-style). */
export function PhotoStrip(props: { onCameraClocks(): void }): JSX.Element {
  const { photos, visible, usage, onCellClick } = usePhotoBrowser();
  const importing = useImportStore((s) => s.active);
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spread = useProjectStore((s) => s.project?.spreads[spreadIndex]);
  const [sizes] = useState(() => ({
    height: tokenPx('--size-strip-photo', 88),
    gap: tokenPx('--space-1', 4),
  }));
  const onSpread = useMemo(
    () => new Set(spread?.frames.flatMap((f) => (f.photoId ? [f.photoId] : [])) ?? []),
    [spread],
  );
  const widthOf = useCallback(
    (p: Photo) => Math.round(sizes.height * Math.min(MAX_ASPECT, p.widthPx / Math.max(1, p.heightPx))),
    [sizes.height],
  );
  const counts = useMemo(() => {
    const used = photos.filter((p) => usage.get(p.id)).length;
    return { all: photos.length, unused: photos.length - used, used };
  }, [photos, usage]);
  const td = strings.dock;

  return (
    <section className="photo-strip" aria-label={strings.panels.photos} data-testid="panel-photos">
      <div className="dock-header">
        <h2 className="section-title">{strings.panels.photos}</h2>
        {photos.length > 0 && (
          <>
            <UsageTabs counts={counts} />
            <PhotoFilters
              layout="bar"
              total={photos.length}
              shown={visible.length}
              onCameraClocks={props.onCameraClocks}
            />
          </>
        )}
        <span className="spacer" />
        <button
          className="icon-button"
          aria-label={td.import}
          title={strings.import.button}
          onClick={() => void startImport()}
          disabled={importing}
        >
          <Icon name="plus" />
        </button>
      </div>
      {photos.length === 0 && !importing && (
        <div className="strip-empty">
          <p className="empty">{strings.empty.photos}</p>
          <button className="button" onClick={() => void startImport()}>
            {strings.import.button}
          </button>
        </div>
      )}
      {photos.length > 0 && visible.length === 0 && (
        <p className="empty strip-empty">{strings.photos.noMatch}</p>
      )}
      {photos.length > 0 && (
        <VirtualRow
          items={visible}
          widthOf={widthOf}
          gap={sizes.gap}
          keyOf={(p) => p.id}
          renderCell={(p) => (
            <PhotoCell
              photo={p}
              uses={usage.get(p.id) ?? 0}
              onSpread={onSpread.has(p.id)}
              onClick={onCellClick}
            />
          )}
          containerProps={{
            className: 'photo-row',
            role: 'listbox',
            'aria-label': strings.panels.photos,
            'aria-multiselectable': true,
            'aria-orientation': 'horizontal',
            'data-testid': 'photo-grid',
            onClick: () => useBrowserStore.getState().clearSelection(),
          }}
        />
      )}
    </section>
  );
}
