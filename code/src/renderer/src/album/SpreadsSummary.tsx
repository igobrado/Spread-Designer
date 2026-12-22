import type { JSX } from 'react';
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

/** Spread count and the last auto-design's warnings, in the header of the spreads dock. */
export function SpreadsSummary(): JSX.Element {
  const count = useProjectStore((s) => s.project?.spreads.length ?? 0);
  const warnings = useAlbumStore((s) => s.warnings);
  if (count === 0) return <span className="dock-meta">{strings.empty.spreads}</span>;
  return (
    <div className="spreads-summary">
      <span data-testid="spreads-summary">
        {count} {t.summary}
      </span>
      {warnings.length > 0 && (
        <ul className="album-warnings" role="alert" data-testid="album-warnings">
          {warnings.map((w) => (
            <li key={w.kind}>{warningText(w)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
