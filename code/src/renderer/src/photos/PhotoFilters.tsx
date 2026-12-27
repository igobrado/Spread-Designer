import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { COLOR_LABELS, type Rating } from '@shared/model';
import {
  isFiltered,
  NO_FILTER,
  type Orientation,
  type PhotoSort,
  type UsageFilter,
} from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { Icon } from '../shell/Icon';
import { useBrowserStore } from './browserStore';

const tp = strings.photos;
const td = strings.dock;
const RATINGS: Rating[] = [1, 2, 3, 4, 5];
const USAGE: UsageFilter[] = ['all', 'unused', 'used'];
const ORIENTATIONS: Orientation[] = ['any', 'landscape', 'portrait'];
const SORTS: PhotoSort[] = ['time', 'name'];

/** All / Unused / Used, the filter used most while designing (Fundy-style). */
export function UsageTabs(props: {
  counts: Record<UsageFilter, number>;
  /** Under each other in the Library, in a row in Design. */
  layout: 'list' | 'row';
}): JSX.Element {
  const usage = useBrowserStore((s) => s.filter.usage);
  return (
    <span className={props.layout === 'row' ? 'tabs tabs-sm' : 'tab-list'} role="group" aria-label={td.usage}>
      {USAGE.map((u) => (
        <button
          key={u}
          className="tab"
          aria-pressed={usage === u}
          onClick={() => useBrowserStore.getState().setFilter({ usage: u })}
          data-testid={`usage-${u}`}
        >
          {td[u]}
          <span className="tab-count">{props.counts[u]}</span>
        </button>
      ))}
    </span>
  );
}

function FilterGroup(props: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div className="filter-group" role="group" aria-label={props.label}>
      <h3 className="section-title">{props.label}</h3>
      {props.children}
    </div>
  );
}

/** One choice out of a few, as text tabs. */
function Choices<T extends string>(props: {
  values: readonly T[];
  value: T;
  text(value: T): string;
  onChoose(value: T): void;
}): JSX.Element {
  return (
    <span className="tabs tabs-sm">
      {props.values.map((v) => (
        <button key={v} className="tab" aria-pressed={v === props.value} onClick={() => props.onChoose(v)}>
          {props.text(v)}
        </button>
      ))}
    </span>
  );
}

/** Rating, label, orientation and sort (P4–P6): in the Library's panel and Design's Filter menu. */
export function PhotoFilterFields(): JSX.Element {
  const { sort, filter, setSort, setFilter } = useBrowserStore();
  return (
    <div className="filter-groups">
      <FilterGroup label={tp.rating}>
        <span className="rating-filter">
          {RATINGS.map((r) => (
            <button
              key={r}
              className="star-button"
              aria-label={tp.starsOrMore(r)}
              title={tp.starsOrMore(r)}
              aria-pressed={filter.minRating === r}
              data-on={r <= filter.minRating || undefined}
              // The chosen star again: any rating.
              onClick={() => setFilter({ minRating: filter.minRating === r ? NO_FILTER.minRating : r })}
            >
              <Icon name="star" />
            </button>
          ))}
        </span>
      </FilterGroup>
      <FilterGroup label={tp.color}>
        <span className="label-filter">
          {COLOR_LABELS.map((c) => (
            <button
              key={c}
              className="label-button"
              data-color={c}
              aria-label={tp.colors[c]}
              title={tp.colors[c]}
              aria-pressed={filter.color === c}
              onClick={() => setFilter({ color: filter.color === c ? undefined : c })}
            />
          ))}
        </span>
      </FilterGroup>
      <FilterGroup label={tp.orientation}>
        <Choices
          values={ORIENTATIONS}
          value={filter.orientation}
          text={(o) => (o === 'any' ? tp.anyOrientation : tp[o])}
          onChoose={(orientation) => setFilter({ orientation })}
        />
      </FilterGroup>
      <FilterGroup label={tp.sort}>
        <Choices
          values={SORTS}
          value={sort}
          text={(s) => (s === 'time' ? tp.sortTime : tp.sortName)}
          onChoose={setSort}
        />
      </FilterGroup>
    </div>
  );
}

/** Design's Filter button; the filters open above it and close on a click elsewhere or Esc. */
export function FilterMenu(): JSX.Element {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const filter = useBrowserStore((s) => s.filter);
  // All / Unused / Used has its own tabs, so it does not count here.
  const active = isFiltered({ ...filter, usage: NO_FILTER.usage });
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open]);
  return (
    <div
      ref={ref}
      className="menu-anchor"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        setOpen(false);
      }}
    >
      <button
        className="button button-quiet"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="filter-menu"
      >
        <Icon name="filter" />
        {td.filter}
        {active && <span className="active-dot" />}
      </button>
      {open && (
        <div className="popover" data-testid="filter-popover">
          <PhotoFilterFields />
        </div>
      )}
    </div>
  );
}

/** "2 of 5 photos"; `big` draws the first number large, for the Library's heading. */
export function PhotoCount(props: { total: number; shown: number; big?: boolean }): JSX.Element {
  const filtered = useBrowserStore((s) => isFiltered(s.filter));
  const first = filtered ? props.shown : props.total;
  return (
    <span className={props.big ? 'big-count-text' : 'photo-count'} data-testid="photo-count">
      {props.big ? <strong className="big-number">{first}</strong> : first}
      <span className="big-count-of">
        {filtered && ` ${tp.shown} ${props.total}`} {tp.count}
      </span>
    </span>
  );
}

export function ClearFilters(): JSX.Element | null {
  const filtered = useBrowserStore((s) => isFiltered(s.filter));
  if (!filtered) return null;
  return (
    <button className="link-button" onClick={() => useBrowserStore.getState().clearFilter()}>
      {tp.clearFilters}
    </button>
  );
}
