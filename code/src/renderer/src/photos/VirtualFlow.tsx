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
  /** Full rows are enlarged to fill the width, so both edges line up. */
  justify?: boolean;
  /** Space under each picture for its caption. */
  captionHeight?: number;
  /** Props for the scroll container (role, label, handlers…). */
  containerProps?: Omit<JSX.IntrinsicElements['div'], 'ref' | 'onScroll' | 'children'> & {
    'data-testid'?: string;
  };
}

interface Row<T> {
  cells: { item: T; left: number; width: number }[];
  top: number;
  height: number;
}

/** Rows that wrap like text, each item as wide as its photo; only rows in view are mounted. */
export function VirtualFlow<T>(props: Props<T>): JSX.Element {
  const { items, rowHeight, gap, widthOf, keyOf, renderCell, containerProps } = props;
  const { justify = false, captionHeight = 0 } = props;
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
    const out: Row<T>[] = [];
    if (view.width === 0) return out;
    let row: { item: T; width: number }[] = [];
    let used = 0;
    let top = 0;
    const close = (full: boolean): void => {
      const gaps = (row.length - 1) * gap;
      const scale = justify && full ? (view.width - gaps) / (used - gaps) : 1;
      let left = 0;
      const cells = row.map(({ item, width }) => {
        const cell = { item, left, width: width * scale };
        left += cell.width + gap;
        return cell;
      });
      const height = rowHeight * scale + captionHeight;
      out.push({ cells, top, height });
      top += height + gap;
      row = [];
      used = 0;
    };
    for (const item of items) {
      const width = widthOf(item);
      if (row.length > 0 && used + gap + width > view.width) close(true);
      used += (row.length > 0 ? gap : 0) + width;
      row.push({ item, width });
    }
    if (row.length > 0) close(false);
    return out;
  }, [items, widthOf, gap, view.width, rowHeight, justify, captionHeight]);

  const last = rows[rows.length - 1];
  const spare = OVERSCAN_ROWS * (rowHeight + captionHeight + gap);
  const inView = rows.filter(
    (r) => r.top + r.height > scrollTop - spare && r.top < scrollTop + view.height + spare,
  );

  return (
    <div {...containerProps} ref={ref} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
      <div className="vgrid-content" style={{ height: last ? last.top + last.height : 0 }}>
        {inView.flatMap((row) =>
          row.cells.map(({ item, left, width }) => (
            <div
              key={keyOf(item)}
              className="vgrid-cell"
              style={{ top: row.top, left, width, height: row.height }}
            >
              {renderCell(item)}
            </div>
          )),
        )}
      </div>
    </div>
  );
}
