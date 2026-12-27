import type { JSX } from 'react';
import { slidesOf } from '@shared/carousel';
import type { AutoDesignWarning } from '@shared/layout';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import { useAlbumStore } from './albumStore';

const t = strings.autoDesign;

function warningText(w: AutoDesignWarning): string {
  switch (w.kind) {
    case 'target-changed':
      return t.targetChanged(w.target, w.count);
    case 'too-many-spreads':
      return t.tooMany(w.count, w.max);
    case 'too-few-spreads':
      return t.tooFew(w.count, w.min);
  }
}

/** Spread count, in the top bar. */
export function SpreadsSummary(): JSX.Element | null {
  const count = useProjectStore((s) => s.project?.spreads.length ?? 0);
  const slides = useProjectStore((s) => slidesOf(s.project));
  if (count === 0) return null;
  return (
    <span className="topbar-format" data-testid="spreads-summary">
      {slides ? strings.carousel.count(slides) : `${count} ${t.summary}`}
    </span>
  );
}

/** What the last auto-design could not meet, over the photo strip. */
export function AlbumWarnings(): JSX.Element | null {
  const warnings = useAlbumStore((s) => s.warnings);
  if (warnings.length === 0) return null;
  return (
    <ul className="album-warnings" role="alert" data-testid="album-warnings">
      {warnings.map((w) => (
        <li key={w.kind}>{warningText(w)}</li>
      ))}
    </ul>
  );
}
