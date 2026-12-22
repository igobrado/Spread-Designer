import type { JSX } from 'react';
import type { LabProfile } from '@shared/lab';
import { getProduct } from '@shared/lab';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { SpreadsSummary } from '../album/SpreadsSummary';
import { addSpreadAfterCurrent } from './commands';
import { useEditorStore } from './editorStore';
import { SpreadStrip } from './SpreadStrip';

/** The spreads row of the bottom dock: count, product range, Review and the spread strip. */
export function SpreadDock(props: {
  project: Project;
  canvas: { w: number; h: number } | undefined;
  profile: LabProfile | undefined;
}): JSX.Element {
  const { project, canvas, profile } = props;
  const product = profile ? getProduct(profile, project.lab.productId) : undefined;
  const td = strings.dock;
  return (
    <section className="spread-dock" aria-label={strings.panels.spreads} data-testid="panel-spreads">
      <div className="dock-header">
        <h2 className="section-title">{strings.panels.spreads}</h2>
        <SpreadsSummary />
        {product && (
          <span className="dock-meta">
            {td.productRange(product.name, product.spreads.min, product.spreads.max)}
          </span>
        )}
        <span className="spacer" />
        <button
          className="button button-quiet"
          onClick={() => useEditorStore.getState().setModule('review')}
          data-testid="open-overview"
        >
          {td.review}
        </button>
        <button className="button button-quiet" onClick={() => canvas && addSpreadAfterCurrent(canvas)}>
          {td.addSpread}
        </button>
      </div>
      {canvas && project.spreads.length > 0 && <SpreadStrip project={project} canvas={canvas} />}
    </section>
  );
}
