import type { JSX } from 'react';
import { strings } from '@shared/strings';
import { useExportStore } from './exportStore';

const t = strings.export;
const tc = strings.carousel;

/** Progress and per-spread errors of the background export (X4); editing goes on meanwhile. */
export function ExportStatus(): JSX.Element | null {
  const status = useExportStore((s) => s.status);
  const error = useExportStore((s) => s.error);
  if (!status && !error) return null;
  const dismiss = (): void => useExportStore.getState().dismiss();

  if (!status) {
    return (
      <div className="export-status" role="alert" data-testid="export-status" data-state="error">
        <p className="export-error">{error}</p>
        <div className="export-actions">
          <button className="link-button" onClick={dismiss}>
            {t.dismiss}
          </button>
        </div>
      </div>
    );
  }

  const settled = status.done + status.failures.length;
  const { slides } = status;
  return (
    <div
      className="export-status"
      role="status"
      data-testid="export-status"
      data-state={
        status.finished ? (status.failures.length || status.jobError ? 'error' : 'done') : 'running'
      }
    >
      <p className="export-title" data-testid="export-progress">
        {slides
          ? status.finished
            ? tc.exported(status.done ? slides : 0, slides)
            : tc.exporting(slides)
          : status.finished
            ? t.finished(status.done, status.total)
            : settled === status.total
              ? t.writingPdf
              : t.progress(settled, status.total)}
      </p>
      {!status.finished && (
        <progress className="export-bar" max={status.total} value={settled} aria-label={t.title} />
      )}
      {status.jobError && (
        <p className="export-error" data-testid="export-job-error">
          {status.jobError}
        </p>
      )}
      {status.failures.length > 0 && (
        <ul className="export-errors">
          {status.failures.map((f) => (
            <li key={f.number} className="export-error" data-testid="export-error">
              {slides ? f.message : t.spreadFailed(f.number, f.message)}
            </li>
          ))}
        </ul>
      )}
      {status.finished && (
        <div className="export-actions">
          <button className="link-button" onClick={() => void window.api.export.openFolder()}>
            {t.openFolder}
          </button>
          <button className="link-button" onClick={dismiss}>
            {t.dismiss}
          </button>
        </div>
      )}
    </div>
  );
}
