import { useEffect, useRef, type JSX } from 'react';
import { actionLabel, actions, formatAccelerator, type ActionDef, type MenuId } from '@shared/actions';
import { strings } from '@shared/strings';

interface Props {
  onClose(): void;
}

/** The menu an action is in; a key without a menu item goes to the menu it belongs with. */
const menuOf = (a: ActionDef): MenuId => a.menu ?? (a.id.startsWith('photo.') ? 'photo' : 'edit');

const GROUPS = (['file', 'edit', 'photo', 'view', 'album', 'help'] as const).map((menu) => ({
  menu,
  rows: actions.filter((a) => menuOf(a) === menu && (a.accelerator ?? a.rendererKey)),
}));

/** Shortcut list by menu, generated from the action registry (E11). */
export function ShortcutsDialog({ onClose }: Props): JSX.Element {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog dialog-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h2 id="shortcuts-title" className="dialog-title">
          {strings.shortcuts.title}
        </h2>
        <div className="shortcut-groups">
          {GROUPS.map(({ menu, rows }) => (
            <section key={menu} className="shortcut-group">
              <h3 className="section-title">{strings.menu[menu]}</h3>
              <dl className="info-list shortcut-list">
                {rows.map((a) => (
                  <div key={a.id} className="shortcut-row">
                    <dt>{actionLabel(a.id)}</dt>
                    <dd>
                      {a.accelerator && <kbd>{formatAccelerator(a.accelerator, window.api.platform)}</kbd>}
                      {a.rendererKey && <kbd>{a.rendererKey}</kbd>}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <div className="dialog-footer">
          <span>{strings.shortcuts.showWith}</span>
          <button ref={closeRef} className="button button-primary" onClick={onClose}>
            {strings.shortcuts.close}
          </button>
        </div>
      </div>
    </div>
  );
}
