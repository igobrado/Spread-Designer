import type { JSX } from 'react';
import type { Guides } from '@shared/guides';

/** Guides as SVG in mm; strokes keep their screen width at any zoom (E6). */
export function GuidesView({ guides }: { guides: Guides }): JSX.Element {
  const { trim, safe, gutter, centreX } = guides;
  return (
    <svg
      className="guides"
      width={trim.w}
      height={trim.h}
      viewBox={`0 0 ${trim.w} ${trim.h}`}
      aria-hidden="true"
    >
      {gutter && (
        <rect
          className="guide-gutter"
          data-testid="guide-gutter"
          x={gutter.x}
          y={gutter.y}
          width={gutter.w}
          height={gutter.h}
        />
      )}
      <rect
        className="guide-safe"
        data-testid="guide-safe"
        x={safe.x}
        y={safe.y}
        width={safe.w}
        height={safe.h}
      />
      <line
        className="guide-centre"
        data-testid="guide-centre"
        x1={centreX}
        y1={0}
        x2={centreX}
        y2={trim.h}
      />
      <rect
        className="guide-trim"
        data-testid="guide-trim"
        x={trim.x}
        y={trim.y}
        width={trim.w}
        height={trim.h}
      />
    </svg>
  );
}
