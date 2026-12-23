import { useLayoutEffect, useMemo, useRef, useState, type JSX, type ReactNode } from 'react';

/** Rows drawn above and below the visible area, so fast scrolling does not show empty rows. */
const OVERSCAN_ROWS = 3;

interface Props<T> {
  items: readonly T[];
  rowHeight: number;
  gap: number;
  widthOf(item: T): number;
  keyOf(item: T): string;
  renderCell(item: T): ReactNode;
  /** Props for the scroll container (role, label, handlers…). */
  containerProps?: Omit<JSX.IntrinsicElements['div'], 'ref' | 'onScroll' | 'children'> & {
    'data-testid'?: string;
  };
}

/** Rows of equal height that wrap like text, each item as wide as its photo; only rows in view are mounted. */
export function VirtualFlow<T>(props: Props<T>): JSX.Element {
  const { items, rowHeight, gap, widthOf, keyOf, renderCell, containerProps } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [scrollTop, setScrollTop] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => {
      const s = getComputedStyle(el);
      setView({
        width: el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight),
        height: el.clientHeight,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const rows = useMemo(() => {
    const out: { item: T; left: number; width: number }[][] = [];
    if (view.width === 0) return out;
    let row: (typeof out)[number] = [];
    let left = 0;
    for (const item of items) {
      const width = widthOf(item);
      if (row.length > 0 && left + width > view.width) {
        out.push(row);
        row = [];
        left = 0;
      }
      row.push({ item, left, width });
      left += width + gap;
    }
    if (row.length > 0) out.push(row);
    return out;
  }, [items, widthOf, gap, view.width]);

  const pitch = rowHeight + gap;
  const first = Math.max(0, Math.floor(scrollTop / pitch) - OVERSCAN_ROWS);
  const last = Math.min(rows.length, Math.ceil((scrollTop + view.height) / pitch) + OVERSCAN_ROWS);

  return (
    <div {...containerProps} ref={ref} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
      <div className="vgrid-content" style={{ height: Math.max(0, rows.length * pitch - gap) }}>
        {rows.slice(first, last).flatMap((row, i) =>
          row.map(({ item, left, width }) => (
            <div
              key={keyOf(item)}
              className="vgrid-cell"
              style={{ top: (first + i) * pitch, left, width, height: rowHeight }}
            >
              {renderCell(item)}
            </div>
          )),
        )}
      </div>
    </div>
  );
}
