import type { JSX } from 'react';
import type { LabProfile } from '@shared/lab';
import { getFormat, getProduct } from '@shared/lab';
import { strings } from '@shared/strings';
import { useEditorStore, type AppModule } from '../editor/editorStore';
import { useProjectStore, type SaveState } from '../project/store';
import { Icon } from './Icon';

const MODULES: AppModule[] = ['library', 'design', 'review'];
const MODULE_ACTION = { library: 'view.library', design: 'view.design', review: 'view.review' } as const;

function saveLabel(save: SaveState): string {
  switch (save.kind) {
    case 'saving':
      return strings.project.saving;
    case 'saved':
      return `${strings.project.savedAt} ${save.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    case 'error':
      return `${strings.project.saveFailed}: ${save.message}`;
    default:
      return '';
  }
}

/** Project, module switcher and the main actions (Lightroom-style top bar). */
export function TopBar(props: {
  version: string | undefined;
  profile: LabProfile | undefined;
  onAutoDesign(): void;
  onExport(): void;
}): JSX.Element {
  const project = useProjectStore((s) => s.project);
  const save = useProjectStore((s) => s.save);
  const canUndo = useProjectStore((s) => s.canUndo);
  const canRedo = useProjectStore((s) => s.canRedo);
  const module = useEditorStore((s) => s.module);
  const product = project && props.profile ? getProduct(props.profile, project.lab.productId) : undefined;
  const format =
    project && props.profile
      ? getFormat(props.profile, project.lab.productId, project.lab.formatId)
      : undefined;

  return (
    <header className="topbar">
      <div className="topbar-side">
        <span className="topbar-mark">
          <Icon name="album" />
        </span>
        {project ? (
          <>
            <span className="topbar-project" data-testid="project-name">
              {project.name}
            </span>
            {product && format && (
              <span className="topbar-format">
                {product.name} · {format.name}
              </span>
            )}
          </>
        ) : (
          <span className="topbar-project">{strings.appName}</span>
        )}
        {props.version && (
          <span className="topbar-version" data-testid="app-version">
            v{props.version}
          </span>
        )}
      </div>

      <nav className="topbar-centre" aria-label={strings.shell.modules}>
        {project && (
          <div className="tabs">
            {MODULES.map((m) => (
              <button
                key={m}
                className="tab"
                aria-pressed={module === m}
                onClick={() => useEditorStore.getState().setModule(m)}
                data-testid={`module-${m}`}
              >
                {strings.actions[MODULE_ACTION[m]]}
              </button>
            ))}
          </div>
        )}
      </nav>

      <div className="topbar-side topbar-actions">
        {project && (
          <>
            <span className="save-status" data-state={save.kind} data-testid="save-status" role="status">
              {saveLabel(save)}
            </span>
            <button
              className="icon-button"
              aria-label={strings.actions['edit.undo']}
              title={strings.actions['edit.undo']}
              disabled={!canUndo}
              onClick={() => useProjectStore.getState().undo()}
            >
              <Icon name="undo" />
            </button>
            <button
              className="icon-button"
              aria-label={strings.actions['edit.redo']}
              title={strings.actions['edit.redo']}
              disabled={!canRedo}
              onClick={() => useProjectStore.getState().redo()}
            >
              <Icon name="redo" />
            </button>
            <button className="button" onClick={props.onAutoDesign} data-testid="topbar-auto-design">
              <Icon name="sparkle" />
              {strings.shell.autoDesign}
            </button>
            <button className="button button-primary" onClick={props.onExport} data-testid="topbar-export">
              {strings.shell.export}
            </button>
          </>
        )}
      </div>
    </header>
  );
}
