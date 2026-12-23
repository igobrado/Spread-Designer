import type { JSX } from 'react';
import { COLOR_LABELS, type ColorLabel, type Rating } from '@shared/model';
import { isFiltered, type Orientation, type PhotoSort, type UsageFilter } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { useBrowserStore } from './browserStore';

const tp = strings.photos;
const td = strings.dock;
const RATINGS: Rating[] = [1, 2, 3, 4, 5];
const USAGE: UsageFilter[] = ['all', 'unused', 'used'];

/** All / Unused / Used, the filter used most while designing (Fundy-style). */
export function UsageTabs(props: { counts?: Record<UsageFilter, number> }): JSX.Element {
  const usage = useBrowserStore((s) => s.filter.usage);
  return (
    <span className="tabs tabs-sm" role="group" aria-label={td.usage}>
      {USAGE.map((u) => (
        <button
          key={u}
          className="tab"
          aria-pressed={usage === u}
          onClick={() => useBrowserStore.getState().setFilter({ usage: u })}
          data-testid={`usage-${u}`}
        >
          {td[u]}
          {props.counts && <span className="tab-count">{props.counts[u]}</span>}
        </button>
      ))}
    </span>
  );
}

/** Sort, rating, label and orientation filters, the photo count and Camera Clocks (P4–P6). */
export function PhotoFilters(props: {
  layout: 'bar' | 'panel';
  total: number;
  shown: number;
  /** Shows the Camera Clocks link (Library; in Design it is in the Photo menu). */
  onCameraClocks?(): void;
}): JSX.Element {
  const { sort, filter, setSort, setFilter, clearFilter } = useBrowserStore();
  const filtered = isFiltered(filter);
  const field = (label: string, control: JSX.Element): JSX.Element =>
    props.layout === 'panel' ? (
      <label className="filter-field">
        <span className="field-label">{label}</span>
        {control}
      </label>
    ) : (
      control
    );
  return (
    <div className={`photo-filters photo-filters-${props.layout}`}>
      {field(
        tp.sort,
        <select
          className="input input-sm"
          aria-label={tp.sort}
          value={sort}
          onChange={(e) => setSort(e.target.value as PhotoSort)}
        >
          <option value="time">{tp.sortTime}</option>
          <option value="name">{tp.sortName}</option>
        </select>,
      )}
      {field(
        tp.rating,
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
        </select>,
      )}
      {field(
        tp.color,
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
        </select>,
      )}
      {field(
        tp.orientation,
        <select
          className="input input-sm"
          aria-label={tp.orientation}
          value={filter.orientation}
          onChange={(e) => setFilter({ orientation: e.target.value as Orientation })}
        >
          <option value="any">{tp.anyOrientation}</option>
          <option value="portrait">{tp.portrait}</option>
          <option value="landscape">{tp.landscape}</option>
        </select>,
      )}
      <span className="photo-summary">
        <span data-testid="photo-count">
          {filtered ? `${props.shown} ${tp.shown} ${props.total}` : props.total} {tp.count}
        </span>
        {filtered && (
          <button className="link-button" onClick={clearFilter}>
            {tp.clearFilters}
          </button>
        )}
        {props.onCameraClocks && (
          <button className="link-button" onClick={props.onCameraClocks}>
            {tp.cameraClocks}
          </button>
        )}
      </span>
    </div>
  );
}
