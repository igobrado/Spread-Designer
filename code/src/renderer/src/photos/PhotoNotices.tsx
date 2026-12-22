import { useState, type JSX } from 'react';
import { fileName } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { relinkMissing, useFileStore } from './fileOps';
import { useImportStore } from './importStore';

const t = strings.import;

/** Import progress, import errors and missing files, as cards in the corner of the window. */
export function PhotoNotices(): JSX.Element {
  const { active, done, total, failures } = useImportStore();
  const [showErrors, setShowErrors] = useState(false);
  const missingCount = useFileStore((s) => s.missing.size);
  const fileMessage = useFileStore((s) => s.message);
  const fileBusy = useFileStore((s) => s.busy);
  return (
    <>
      {active && (
        <div className="status-card" role="status" data-testid="import-progress">
          <span>
            {t.progress} {done} {t.of} {total}
          </span>
          <progress className="status-bar" max={total} value={done} />
        </div>
      )}

      {failures.length > 0 && (
        <div className="status-card status-card-danger" data-testid="import-errors">
          <span>
            {failures.length} {t.failed}{' '}
            <button className="link-button" onClick={() => setShowErrors((v) => !v)}>
              {showErrors ? t.hideErrors : t.showErrors}
            </button>
          </span>
          {showErrors && (
            <ul className="status-list">
              {failures.map((f) => (
                <li key={f.path} title={f.message}>
                  {fileName(f.path)}: {f.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {missingCount > 0 && (
        <div className="status-card status-card-danger" role="alert" data-testid="missing-notice">
          <span>
            {missingCount} {missingCount === 1 ? strings.relink.missingOne : strings.relink.missing}
          </span>
          <div className="status-actions">
            <button className="link-button" onClick={() => void relinkMissing()} disabled={fileBusy}>
              {strings.relink.relinkButton}
            </button>
          </div>
        </div>
      )}

      {fileMessage && (
        <div className="status-card" role="status" data-testid="photo-message">
          <span>{fileMessage}</span>
          <div className="status-actions">
            <button className="link-button" onClick={() => useFileStore.getState().dismiss()}>
              {strings.relink.dismiss}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
