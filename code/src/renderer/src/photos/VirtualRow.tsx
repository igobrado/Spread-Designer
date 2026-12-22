import { useLayoutEffect, useMemo, useRef, useState, type JSX, type ReactNode } from 'react';

/** Screen widths drawn left and right of the visible area, so fast scrolling shows no gaps. */
const OVERSCAN = 1;

interface Props<T> {
  items: readonly T[];
  /** Cell width in CSS pixels; cells may differ (photos keep their aspect ratio). */
  widthOf(item: T): number;
  gap: number;
  keyOf(item: T): string;
  renderCell(item: T): ReactNode;
  containerProps?: Omit<JSX.IntrinsicElements['div'], 'ref' | 'onScroll' | 'onWheel' | 'children'> & {
    'data-testid'?: string;
  };
}

/** Index of the last offset that is <= x (offsets are ascending). */
function lastAtOrBefore(offsets: readonly number[], x: number): number {
  let lo = 0;
  let hi = offsets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((offsets[mid] ?? 0) <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * One horizontal row that only mounts the cells in view (architecture §7). A vertical wheel
 * scrolls it sideways, as in a filmstrip.
 */
export function VirtualRow<T>({
  items,
  widthOf,
  gap,
  keyOf,
  renderCell,
  containerProps,
}: Props<T>): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { offsets, widths, total } = useMemo(() => {
    const offsets: number[] = [];
    const widths: number[] = [];
    let x = 0;
    for (const item of items) {
      const w = widthOf(item);
      offsets.push(x);
      widths.push(w);
      x += w + gap;
    }
    return { offsets, widths, total: Math.max(0, x - gap) };
  }, [items, widthOf, gap]);

  const from = items.length ? lastAtOrBefore(offsets, scrollLeft - OVERSCAN * width) : 0;
  const to = items.length ? lastAtOrBefore(offsets, scrollLeft + (1 + OVERSCAN) * width) : -1;
  const cells: ReactNode[] = [];
  for (let i = from; i <= to; i++) {
    const item = items[i] as T;
    cells.push(
      <div key={keyOf(item)} className="vrow-cell" style={{ left: offsets[i], width: widths[i] }}>
        {renderCell(item)}
      </div>,
    );
  }

  return (
    <div
      {...containerProps}
      ref={ref}
      onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
      }}
    >
      <div className="vrow-content" style={{ width: total }}>
        {cells}
      </div>
    </div>
  );
}
