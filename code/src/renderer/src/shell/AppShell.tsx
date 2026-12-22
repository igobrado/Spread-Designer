import { useEffect, useState, type JSX, type ReactNode } from 'react';
import { strings } from '@shared/strings';
import { ShortcutsDialog } from './ShortcutsDialog';
import { useActions } from './useActions';

function Panel(props: {
  area: 'left' | 'right' | 'bottom';
  title: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <section
      className={`panel panel-${props.area}`}
      aria-label={props.title}
      data-testid={`panel-${props.area}`}
    >
      <header className="panel-header">{props.title}</header>
      <div className="panel-body">{props.children}</div>
    </section>
  );
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function AppShell(): JSX.Element {
  const [version, setVersion] = useState<string>();
  const [left, setLeft] = useState(true);
  const [right, setRight] = useState(true);
  const [bottom, setBottom] = useState(true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    void window.api.app.getVersion().then(setVersion);
  }, []);

  useActions({
    'view.toggleLeftPanel': () => setLeft((v) => !v),
    'view.toggleRightPanel': () => setRight((v) => !v),
    'view.toggleBottomPanel': () => setBottom((v) => !v),
    'help.shortcuts': () => setShortcutsOpen(true),
  });

  // `?` is not a reliable menu accelerator across keyboard layouts, so it is handled here.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === '?' && !isTyping(e.target)) setShortcutsOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="shell">
      <header className="topbar">
        <span className="topbar-title">{strings.appName}</span>
        {version && (
          <span className="topbar-version" data-testid="app-version">
            v{version}
          </span>
        )}
        <span className="topbar-spacer" />
      </header>

      {left && (
        <Panel area="left" title={strings.panels.photos}>
          <p className="empty">{strings.empty.photos}</p>
        </Panel>
      )}

      <main className="workspace" aria-label={strings.panels.spread}>
        <p className="empty">{strings.empty.spread}</p>
      </main>

      {right && (
        <Panel area="right" title={strings.panels.properties}>
          <p className="empty">{strings.empty.properties}</p>
        </Panel>
      )}

      {bottom && (
        <Panel area="bottom" title={strings.panels.spreads}>
          <p className="empty">{strings.empty.spreads}</p>
        </Panel>
      )}

      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}
