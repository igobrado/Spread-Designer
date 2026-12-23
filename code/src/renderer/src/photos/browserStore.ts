import { create } from 'zustand';
import { NO_FILTER, type PhotoFilter, type PhotoSort } from '@shared/photoBrowser';

const HEIGHT_KEY = 'design-photos-height';

function savedHeight(): number | undefined {
  const value = Number(localStorage.getItem(HEIGHT_KEY));
  return value > 0 ? value : undefined;
}

/** View state of the photo strip. Not saved in the project: it is how the user looks at it right now. */
interface BrowserState {
  sort: PhotoSort;
  filter: PhotoFilter;
  /** Thumbnail cell size in CSS pixels; undefined until the user moves the slider (token default). */
  thumbSize: number | undefined;
  /** Photo height in the Design browser, likewise. */
  designThumbSize: number | undefined;
  /** Height of the photos under the spreads, CSS px, kept between runs; undefined for the usual split. */
  designHeight: number | undefined;
  selected: ReadonlySet<string>;
  /** Last plainly clicked photo, the start of a Shift-click range. */
  anchor: string | undefined;
  setSort(sort: PhotoSort): void;
  setFilter(patch: Partial<PhotoFilter>): void;
  clearFilter(): void;
  setThumbSize(size: number): void;
  setDesignThumbSize(size: number): void;
  setDesignHeight(height: number | undefined): void;
  select(ids: Iterable<string>, anchor?: string): void;
  clearSelection(): void;
}

export const useBrowserStore = create<BrowserState>((set) => ({
  sort: 'time',
  filter: NO_FILTER,
  thumbSize: undefined,
  designThumbSize: undefined,
  designHeight: savedHeight(),
  selected: new Set(),
  anchor: undefined,
  setSort: (sort) => set({ sort }),
  setFilter: (patch) => set((s) => ({ filter: { ...s.filter, ...patch } })),
  clearFilter: () => set({ filter: NO_FILTER }),
  setThumbSize: (thumbSize) => set({ thumbSize }),
  setDesignThumbSize: (designThumbSize) => set({ designThumbSize }),
  setDesignHeight: (designHeight) => {
    if (designHeight === undefined) localStorage.removeItem(HEIGHT_KEY);
    else localStorage.setItem(HEIGHT_KEY, String(designHeight));
    set({ designHeight });
  },
  select: (ids, anchor) => set((s) => ({ selected: new Set(ids), anchor: anchor ?? s.anchor })),
  clearSelection: () => set({ selected: new Set(), anchor: undefined }),
}));
