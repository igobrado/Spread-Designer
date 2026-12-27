import type { JSX } from 'react';
import { slidesOf } from '@shared/carousel';
import type { LabProfile } from '@shared/lab';
import { chosenFormat, chosenProduct } from '@shared/lab';
import { strings } from '@shared/strings';
import { useEditorStore, type AppModule } from '../editor/editorStore';
import { useProjectStore, type SaveState } from '../project/store';
import { SpreadsSummary } from '../album/SpreadsSummary';
import { useTheme } from '../lib/theme';
import { Icon, type IconName } from './Icon';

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

function PanelToggle(props: {
  icon: IconName;
  label: string;
  shown: boolean;
  testId: string;
  onClick(): void;
}): JSX.Element {
  return (
    <button
      className="icon-button panel-toggle"
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.shown}
      onClick={props.onClick}
      data-testid={props.testId}
    >
      <Icon name={props.icon} />
    </button>
  );
}

/** Switches between light and dark; View › Theme also offers the system's choice. */
function ThemeButton(): JSX.Element {
  const dark = useTheme((s) => s.theme === 'dark');
  const label = dark ? strings.shell.toLight : strings.shell.toDark;
  return (
    <button
      className="icon-button"
      aria-label={label}
      title={label}
      onClick={() => void window.api.theme.set(dark ? 'light' : 'dark')}
      data-testid="theme-toggle"
    >
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}

/** Project, module switcher and the main actions (Lightroom-style top bar). */
export function TopBar(props: {
  version: string | undefined;
  profile: LabProfile | undefined;
  /** Undefined in Review, which has no photos panel. */
  photosShown: boolean | undefined;
  inspectorShown: boolean;
  onTogglePhotos(): void;
  onToggleInspector(): void;
  onExport(): void;
}): JSX.Element {
  const project = useProjectStore((s) => s.project);
  const save = useProjectStore((s) => s.save);
  const canUndo = useProjectStore((s) => s.canUndo);
  const canRedo = useProjectStore((s) => s.canRedo);
  const module = useEditorStore((s) => s.module);
  const product = project && props.profile ? chosenProduct(props.profile, project.lab) : undefined;
  const format = project && props.profile ? chosenFormat(props.profile, project.lab) : undefined;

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
            {format && (
              <span className="topbar-format">
                {product?.name ?? strings.customSize.name} · {format.name}
              </span>
            )}
            <SpreadsSummary />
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
            {MODULES.filter((m) => m !== 'review' || !slidesOf(project)).map((m) => (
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
            <span className="toolbar-separator" />
            {props.photosShown !== undefined && (
              <PanelToggle
                icon="photosPanel"
                label={strings.actions['view.toggleLeftPanel']}
                shown={props.photosShown}
                testId="toggle-photos"
                onClick={props.onTogglePhotos}
              />
            )}
            <PanelToggle
              icon="sidePanel"
              label={strings.actions['view.toggleRightPanel']}
              shown={props.inspectorShown}
              testId="toggle-inspector"
              onClick={props.onToggleInspector}
            />
          </>
        )}
        <ThemeButton />
        {project && (
          <button className="button button-primary" onClick={props.onExport} data-testid="topbar-export">
            {strings.shell.export}
          </button>
        )}
      </div>
    </header>
  );
}
