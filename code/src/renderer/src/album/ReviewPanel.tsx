import { useMemo, type JSX } from 'react';
import { lowDpiFrames } from '@shared/albumCheck';
import { chosenFormat, chosenProduct, type LabProfile } from '@shared/lab';
import { LOW_DPI } from '@shared/layout';
import type { Project } from '@shared/model';
import { photoUsage } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { useEditorStore } from '../editor/editorStore';
import { useFileStore } from '../photos/fileOps';
import { Icon, type IconName } from '../shell/Icon';

const tr = strings.review;

function Check(props: {
  icon: IconName;
  tone: 'ok' | 'warn' | 'info';
  children: JSX.Element | string;
}): JSX.Element {
  return (
    <li className={`check check-${props.tone}`}>
      <Icon name={props.icon} />
      <span>{props.children}</span>
    </li>
  );
}

/** Review right panel: the album at a glance, what to fix before export, and the exports. */
export function ReviewPanel(props: {
  project: Project;
  profile: LabProfile | undefined;
  onExport(): void;
  onPackage(): void;
  onChangeFormat(): void;
}): JSX.Element {
  const { project, profile } = props;
  const missing = useFileStore((s) => s.missing.size);
  const product = profile ? chosenProduct(profile, project.lab) : undefined;
  const format = profile ? chosenFormat(profile, project.lab) : undefined;
  const count = project.spreads.length;
  const low = useMemo(() => lowDpiFrames(project), [project]);
  const used = useMemo(() => {
    const usage = photoUsage(project);
    return project.photos.filter((p) => usage.get(p.id)).length;
  }, [project]);
  const lowSpreads = [...new Set(low.map((f) => f.spreadIndex))];
  const inRange = product ? count >= product.spreads.min && count <= product.spreads.max : true;
  const open = (i: number): void => {
    useEditorStore.getState().setSpread(i);
    useEditorStore.getState().setModule('design');
  };

  return (
    <div className="panel-sections">
      <section className="panel-section">
        <h2 className="section-title">{tr.album}</h2>
        <dl className="info-list">
          {product && (
            <>
              <dt>{tr.product}</dt>
              <dd>{product.name}</dd>
            </>
          )}
          <dt>{tr.format}</dt>
          <dd>{format?.name ?? strings.library.none}</dd>
          <dt>{tr.spreads}</dt>
          <dd>{count}</dd>
          <dt>{tr.photos}</dt>
          <dd>{tr.photosUsed(used, project.photos.length)}</dd>
        </dl>
        <div>
          <button className="link-button" onClick={props.onChangeFormat}>
            {tr.changeFormat}
          </button>
        </div>
      </section>

      <section className="panel-section" data-testid="review-checks">
        <h2 className="section-title">{tr.checks}</h2>
        <ul className="check-list">
          {product && (
            <Check icon={inRange ? 'check' : 'warning'} tone={inRange ? 'ok' : 'warn'}>
              {inRange
                ? tr.spreadCountOk(count, product.spreads.min, product.spreads.max)
                : tr.spreadCountOff(count, product.spreads.min, product.spreads.max)}
            </Check>
          )}
          {low.length === 0 ? (
            <Check icon="check" tone="ok">
              {tr.lowDpiNone(LOW_DPI)}
            </Check>
          ) : (
            <Check icon="warning" tone="warn">
              <>
                {tr.lowDpi(low.length, LOW_DPI)}
                <span className="check-links">
                  {tr.spreads}
                  {lowSpreads.map((i) => (
                    <button key={i} className="link-button" onClick={() => open(i)}>
                      {i + 1}
                    </button>
                  ))}
                </span>
              </>
            </Check>
          )}
          {missing > 0 && (
            <Check icon="warning" tone="warn">
              {tr.missing(missing)}
            </Check>
          )}
          {project.photos.length - used > 0 && (
            <Check icon="info" tone="info">
              {tr.unused(project.photos.length - used)}
            </Check>
          )}
        </ul>
      </section>

      <section className="panel-section">
        <h2 className="section-title">{tr.export}</h2>
        <button className="button button-primary button-block" onClick={props.onExport}>
          {tr.exportLab}
        </button>
        <button className="button button-block" onClick={props.onPackage}>
          {tr.exportPackage}
        </button>
      </section>
    </div>
  );
}
