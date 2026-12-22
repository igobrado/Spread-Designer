import { useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';

/** Rows drawn above and below the visible area, so fast scrolling does not show empty cells. */
const OVERSCAN_ROWS = 3;

interface Props<T> {
  items: readonly T[];
  /** Wanted cell size; cells stretch so that the columns fill the width. */
  cellSize: number;
  gap: number;
  keyOf(item: T): string;
  renderCell(item: T): ReactNode;
  /** Props for the scroll container (role, label, handlers…). */
  containerProps?: Omit<JSX.IntrinsicElements['div'], 'ref' | 'onScroll' | 'children'> & {
    'data-testid'?: string;
  };
}

/**
 * Square-cell grid that only mounts the rows in view (architecture §7), so thousands of photos
 * cost no more to scroll than a screenful.
 */
export function VirtualGrid<T>({
  items,
  cellSize,
  gap,
  keyOf,
  renderCell,
  containerProps,
}: Props<T>): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [scrollTop, setScrollTop] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => setView({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const columns = Math.max(1, Math.floor((view.width + gap) / (cellSize + gap)));
  const cell = view.width > 0 ? (view.width - (columns - 1) * gap) / columns : cellSize;
  const rowHeight = cell + gap;
  const rows = Math.ceil(items.length / columns);
  const firstRow = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN_ROWS);
  const lastRow = Math.min(rows, Math.ceil((scrollTop + view.height) / rowHeight) + OVERSCAN_ROWS);

  const cells: ReactNode[] = [];
  for (let index = firstRow * columns; index < Math.min(items.length, lastRow * columns); index++) {
    const item = items[index] as T;
    const row = Math.floor(index / columns);
    const col = index % columns;
    cells.push(
      <div
        key={keyOf(item)}
        className="vgrid-cell"
        style={{ top: row * rowHeight, left: col * (cell + gap), width: cell, height: cell }}
      >
        {renderCell(item)}
      </div>,
    );
  }

  return (
    <div {...containerProps} ref={ref} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
      <div className="vgrid-content" style={{ height: Math.max(0, rows * rowHeight - gap) }}>
        {cells}
      </div>
    </div>
  );
}
