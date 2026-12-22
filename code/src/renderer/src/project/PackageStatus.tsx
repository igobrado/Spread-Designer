import type { JSX } from 'react';
import { strings } from '@shared/strings';
import { usePackageStore } from './packageStore';

const t = strings.package;

const mb = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(0)} MB`;

/** Progress and result of writing or opening a project package (P9). */
export function PackageStatus(): JSX.Element | null {
  const { busy, progress, message } = usePackageStore();
  if (!busy && !message) return null;
  let text = '';
  if (progress?.phase === 'write') text = t.writing(mb(progress.done), mb(progress.total));
  else if (progress?.phase === 'unpack') text = t.unpacking(progress.done, progress.total);
  else if (progress?.phase === 'previews') text = t.previews(progress.done, progress.total);

  return (
    <div
      className="export-status package-status"
      role="status"
      data-testid="package-status"
      data-state={busy ? 'running' : message?.kind}
    >
      {busy && (
        <>
          <p className="export-title" data-testid="package-progress">
            {text}
          </p>
          {progress && (
            <progress
              className="export-bar"
              max={progress.total || 1}
              value={progress.done}
              aria-label={text}
            />
          )}
        </>
      )}
      {!busy && message && (
        <>
          <p
            className={message.kind === 'error' ? 'export-error' : 'export-title'}
            data-testid="package-message"
          >
            {message.text}
          </p>
          <div className="export-actions">
            <button className="link-button" onClick={() => usePackageStore.setState({ message: undefined })}>
              {t.dismiss}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
