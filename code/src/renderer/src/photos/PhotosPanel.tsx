import { useState, type JSX } from 'react';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import { useImportStore } from './importStore';
import { startImport } from './useImport';

const t = strings.import;

/** Photos panel content for task 05; task 06 replaces the grid with a virtualized one. */
export function PhotosPanel(): JSX.Element {
  const photos = useProjectStore((s) => s.project?.photos);
  const hasProject = useProjectStore((s) => Boolean(s.project));
  const { active, done, total, failures } = useImportStore();
  const [showErrors, setShowErrors] = useState(false);

  if (!hasProject) return <p className="empty">{t.needProject}</p>;

  return (
    <div className="photos">
      <button className="button" onClick={() => void startImport()} disabled={active}>
        {t.button}
      </button>

      {active && (
        <div className="import-progress" role="status" data-testid="import-progress">
          <span>
            {t.progress} {done} {t.of} {total}
          </span>
          <progress max={total} value={done} />
        </div>
      )}

      {failures.length > 0 && (
        <div className="import-errors" data-testid="import-errors">
          <span>
            {failures.length} {t.failed}
          </span>{' '}
          <button className="link-button" onClick={() => setShowErrors((v) => !v)}>
            {showErrors ? t.hideErrors : t.showErrors}
          </button>
          {showErrors && (
            <ul>
              {failures.map((f) => (
                <li key={f.path} title={f.message}>
                  {f.path.split(/[\\/]/).pop()}: {f.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {photos && photos.length > 0 ? (
        <div className="thumb-grid" data-testid="photo-grid">
          {photos.map((p) => (
            <img
              key={p.id}
              className="thumb"
              src={`sdimg://thumb/${p.quickHash}`}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ))}
        </div>
      ) : (
        !active && <p className="empty">{strings.empty.photos}</p>
      )}
    </div>
  );
}
