import { useEffect, useMemo, useState, type JSX, type MouseEvent } from 'react';
import { COLOR_LABELS, type ColorLabel, type Photo, type Rating } from '@shared/model';
import {
  fileName,
  filterPhotos,
  isFiltered,
  markForKey,
  markPhotos,
  photoUsage,
  rangeIds,
  sortPhotos,
  type Orientation,
  type PhotoSort,
} from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { isTyping } from '../lib/keys';
import { tokenPx } from '../lib/tokens';
import { useProjectStore } from '../project/store';
import { useBrowserStore } from './browserStore';
import { relinkMissing, useFileStore } from './fileOps';
import { useImportStore } from './importStore';
import { startImport } from './useImport';
import { VirtualGrid } from './VirtualGrid';
import { PHOTO_DRAG_TYPE } from '../editor/gestures';

const t = strings.import;
const tp = strings.photos;
const RATINGS: Rating[] = [1, 2, 3, 4, 5];

interface Props {
  onCameraClocks(): void;
}

function HeroFlag(): JSX.Element {
  return (
    <svg className="thumb-hero-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 1.5v13M3 2.5h9l-2 3 2 3H3" fill="currentColor" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** Development aid (task 08): outlines detected faces over the thumbnail. */
function FaceBoxes({ photo }: { photo: Photo }): JSX.Element {
  const landscape = photo.widthPx >= photo.heightPx;
  return (
    <div
      className="thumb-faces"
      data-testid="face-boxes"
      style={{
        aspectRatio: `${photo.widthPx} / ${photo.heightPx}`,
        ...(landscape ? { width: '100%' } : { height: '100%' }),
      }}
    >
      {photo.faces.map((f, i) => (
        <span
          key={i}
          className="thumb-face"
          style={{
            left: `${f.x * 100}%`,
            top: `${f.y * 100}%`,
            width: `${f.w * 100}%`,
            height: `${f.h * 100}%`,
          }}
        />
      ))}
    </div>
  );
}

function PhotoCell(props: {
  photo: Photo;
  uses: number;
  onClick(e: MouseEvent, id: string): void;
}): JSX.Element {
  const { photo, uses } = props;
  const selected = useBrowserStore((s) => s.selected.has(photo.id));
  const missing = useFileStore((s) => s.missing.has(photo.id));
  const name = fileName(photo.path);
  return (
    <div
      className="thumb-cell"
      role="option"
      aria-selected={selected}
      aria-label={name}
      title={name}
      data-used={uses > 0 || undefined}
      data-missing={missing || undefined}
      onClick={(e) => props.onClick(e, photo.id)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(PHOTO_DRAG_TYPE, photo.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <img
        className="thumb"
        src={`sdimg://thumb/${photo.quickHash}`}
        alt=""
        decoding="async"
        draggable={false}
      />
      {import.meta.env.DEV && photo.faces.length > 0 && <FaceBoxes photo={photo} />}
      {photo.hero && (
        <span className="thumb-hero" title={tp.hero} data-testid="hero-flag">
          <HeroFlag />
        </span>
      )}
      {missing && (
        <span className="thumb-missing" title={strings.relink.missingBadge} data-testid="missing-badge">
          !
        </span>
      )}
      {uses > 0 && (
        <span className="thumb-uses" title={tp.usedTimes} data-testid="usage-count">
          {uses}
        </span>
      )}
      {(photo.rating ?? 0) > 0 && (
        <span className="thumb-rating" aria-label={`${photo.rating} ★`}>
          {'★'.repeat(photo.rating ?? 0)}
        </span>
      )}
      {photo.color && (
        <span className="thumb-label" data-color={photo.color} title={tp.colors[photo.color]} />
      )}
    </div>
  );
}

/** Photo strip (P4–P6): virtualized thumbnails with usage, marks, sorting and filters. */
export function PhotosPanel({ onCameraClocks }: Props): JSX.Element {
  const project = useProjectStore((s) => s.project);
  const update = useProjectStore((s) => s.update);
  const { active, done, total, failures } = useImportStore();
  const [showErrors, setShowErrors] = useState(false);
  const missingCount = useFileStore((s) => s.missing.size);
  const fileMessage = useFileStore((s) => s.message);
  const fileBusy = useFileStore((s) => s.busy);
  const { sort, filter, thumbSize, setSort, setFilter, clearFilter, setThumbSize } = useBrowserStore();
  const [sizes] = useState(() => ({
    min: tokenPx('--size-thumb-min', 56),
    max: tokenPx('--size-thumb-max', 200),
    initial: tokenPx('--size-thumb', 96),
    gap: tokenPx('--space-1', 4),
  }));

  const photos = project?.photos;
  const spreads = project?.spreads;
  const offsets = project?.settings.cameraOffsetsSec;
  const usage = useMemo(() => photoUsage({ spreads: spreads ?? [] }), [spreads]);
  const visible = useMemo(
    () => filterPhotos(sortPhotos(photos ?? [], sort, offsets), filter, usage),
    [photos, sort, offsets, filter, usage],
  );

  // Marks apply to the selected photos; single keys stay free while typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const { selected, clearSelection } = useBrowserStore.getState();
      if (!selected.size) return;
      if (e.key === 'Escape') {
        clearSelection();
        return;
      }
      const mark = markForKey(e.key);
      if (!mark) return;
      e.preventDefault();
      update((p) => markPhotos(p, selected, mark));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [update]);

  if (!project) return <p className="empty">{t.needProject}</p>;

  const onCellClick = (e: MouseEvent, id: string): void => {
    e.stopPropagation();
    const { selected, anchor, select } = useBrowserStore.getState();
    if (e.shiftKey && anchor) {
      select(rangeIds(visible, anchor, id));
    } else if (e.metaKey || e.ctrlKey) {
      const next = new Set(selected);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      select(next, id);
    } else {
      select([id], id);
    }
  };

  const count = project.photos.length;

  return (
    <div className="photos">
      <button className="button" onClick={() => void startImport()} disabled={active}>
        {t.button}
      </button>

      {active && (
        <div className="import-progress" role="status" data-testid="import-progress">
          <span>
            {t.progress} {done} {t.of} {total}
          </span>
          <progress max={total} value={done} />
        </div>
      )}

      {failures.length > 0 && (
        <div className="import-errors" data-testid="import-errors">
          <span>
            {failures.length} {t.failed}
          </span>{' '}
          <button className="link-button" onClick={() => setShowErrors((v) => !v)}>
            {showErrors ? t.hideErrors : t.showErrors}
          </button>
          {showErrors && (
            <ul>
              {failures.map((f) => (
                <li key={f.path} title={f.message}>
                  {fileName(f.path)}: {f.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {missingCount > 0 && (
        <div className="photo-notice photo-notice-warning" role="alert" data-testid="missing-notice">
          <span>
            {missingCount} {missingCount === 1 ? strings.relink.missingOne : strings.relink.missing}
          </span>
          <button className="link-button" onClick={() => void relinkMissing()} disabled={fileBusy}>
            {strings.relink.relinkButton}
          </button>
        </div>
      )}

      {fileMessage && (
        <div className="photo-notice" role="status" data-testid="photo-message">
          <span>{fileMessage}</span>
          <button className="link-button" onClick={() => useFileStore.getState().dismiss()}>
            {strings.relink.dismiss}
          </button>
        </div>
      )}

      {count > 0 && (
        <div className="photo-controls">
          <div className="photo-controls-row">
            <label className="field-inline">
              <span>{tp.sort}</span>
              <select
                className="input input-sm"
                value={sort}
                onChange={(e) => setSort(e.target.value as PhotoSort)}
              >
                <option value="time">{tp.sortTime}</option>
                <option value="name">{tp.sortName}</option>
              </select>
            </label>
            <input
              className="thumb-size"
              type="range"
              aria-label={tp.thumbSize}
              title={tp.thumbSize}
              min={sizes.min}
              max={sizes.max}
              step={4}
              value={thumbSize ?? sizes.initial}
              onChange={(e) => setThumbSize(Number(e.target.value))}
            />
          </div>
          <div className="photo-controls-row">
            <select
              className="input input-sm"
              aria-label={tp.rating}
              value={filter.minRating}
              onChange={(e) => setFilter({ minRating: Number(e.target.value) as Rating })}
            >
              <option value={0}>{tp.anyRating}</option>
              {RATINGS.map((r) => (
                <option key={r} value={r}>
                  {r} {tp.starsOrMore}
                </option>
              ))}
            </select>
            <select
              className="input input-sm"
              aria-label={tp.color}
              value={filter.color ?? ''}
              onChange={(e) => setFilter({ color: (e.target.value || undefined) as ColorLabel | undefined })}
            >
              <option value="">{tp.anyColor}</option>
              {COLOR_LABELS.map((c) => (
                <option key={c} value={c}>
                  {tp.colors[c]}
                </option>
              ))}
            </select>
          </div>
          <div className="photo-controls-row">
            <select
              className="input input-sm"
              aria-label={tp.orientation}
              value={filter.orientation}
              onChange={(e) => setFilter({ orientation: e.target.value as Orientation })}
            >
              <option value="any">{tp.anyOrientation}</option>
              <option value="portrait">{tp.portrait}</option>
              <option value="landscape">{tp.landscape}</option>
            </select>
            <label className="field-inline">
              <input
                type="checkbox"
                checked={filter.unusedOnly}
                onChange={(e) => setFilter({ unusedOnly: e.target.checked })}
              />
              <span>{tp.unusedOnly}</span>
            </label>
          </div>
          <div className="photo-controls-row photo-summary">
            <span data-testid="photo-count">
              {isFiltered(filter) ? `${visible.length} ${tp.shown} ${count}` : count} {tp.count}
            </span>
            {isFiltered(filter) && (
              <button className="link-button" onClick={clearFilter}>
                {tp.clearFilters}
              </button>
            )}
            <button className="link-button" onClick={onCameraClocks}>
              {tp.cameraClocks}
            </button>
          </div>
        </div>
      )}

      {count === 0 && !active && <p className="empty">{strings.empty.photos}</p>}
      {count > 0 && visible.length === 0 && <p className="empty">{tp.noMatch}</p>}

      {count > 0 && (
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
