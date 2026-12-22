import { useEffect, useRef, type JSX } from 'react';
import { actionLabel, actions, formatAccelerator } from '@shared/actions';
import { strings } from '@shared/strings';

interface Props {
  onClose(): void;
}

/** Shortcut list generated from the action registry (E11). */
export function ShortcutsDialog({ onClose }: Props): JSX.Element {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);

  const rows = actions.filter((a) => a.accelerator ?? a.rendererKey);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h2 id="shortcuts-title" className="dialog-title">
          {strings.shortcuts.title}
        </h2>
        <dl className="shortcut-list">
          {rows.map((a) => (
            <div key={a.id} className="shortcut-row">
              <dt>{actionLabel(a.id)}</dt>
              <dd>
                {a.accelerator && <kbd>{formatAccelerator(a.accelerator, window.api.platform)}</kbd>}{' '}
                {a.rendererKey && <kbd>{a.rendererKey}</kbd>}
              </dd>
            </div>
          ))}
        </dl>
        <div className="dialog-footer">
          <span>{strings.shortcuts.showWith}</span>
          <button ref={closeRef} className="button" onClick={onClose}>
            {strings.shortcuts.close}
          </button>
        </div>
      </div>
    </div>
  );
}
