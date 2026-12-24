import type { JSX } from 'react';
import { strings } from '@shared/strings';
import type { UpdateStatus } from '@shared/updates';
import { dismissUpdate, installUpdate, useUpdateStore } from './updateStore';

const t = strings.updates;

function textOf(status: UpdateStatus): string {
  switch (status.state) {
    case 'checking':
      return t.checking;
    case 'current':
      return t.current(status.version);
    case 'downloading':
      return t.downloading(status.version, status.percent);
    case 'ready':
      return t.ready(status.version);
    case 'available':
      return t.available(status.version);
    case 'failed':
      return t.failed[status.step];
    case 'not-installed':
      return t.notInstalled;
  }
}

/** A new version, or the result of Help › Check for Updates (G7). */
export function UpdateNotice(): JSX.Element | null {
  const { status, refused } = useUpdateStore();
  if (!status) return null;
  const { state } = status;
  const text = textOf(status);
  return (
    <div className="export-status" role="status" data-testid="update-status" data-state={state}>
      <p className={state === 'failed' ? 'export-error' : 'export-title'}>{text}</p>
      {state === 'downloading' && (
        <progress className="export-bar" max={100} value={status.percent} aria-label={text} />
      )}
      {refused && <p className="export-error">{t.refused[refused]}</p>}
      {state !== 'checking' && (
        <div className="export-actions">
          {state === 'ready' && (
            <button className="link-button" onClick={() => void installUpdate()}>
              {t.restart}
            </button>
          )}
          {state === 'available' && (
            <button className="link-button" onClick={() => void window.api.updates.download()}>
              {t.download}
            </button>
          )}
          <button className="link-button" onClick={dismissUpdate}>
            {state === 'ready' || state === 'available' ? t.later : t.dismiss}
          </button>
        </div>
      )}
    </div>
  );
}
