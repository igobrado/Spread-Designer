import { useEffect, useState, type JSX, type ReactNode } from 'react';
import { exportSize } from '@shared/exportPlan';
import { spreadSizeMm, type LabProfile } from '@shared/lab';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { AlbumOverview } from '../album/AlbumOverview';
import { AutoDesignDialog } from '../album/AutoDesignDialog';
import { ChangeFormatDialog } from '../album/ChangeFormatDialog';
import { ExportDialog } from '../export/ExportDialog';
import { listenToExports } from '../export/exportStore';
import { ExportStatus } from '../export/ExportStatus';
import { SpreadsSummary } from '../album/SpreadsSummary';
import { useEditorStore } from '../editor/editorStore';
import { addSpreadAfterCurrent, deleteCurrentSpread, saveCurrentTemplate } from '../editor/commands';
import { loadFonts } from '../editor/fonts';
import { SpreadCanvas } from '../editor/SpreadCanvas';
import { SpreadStrip } from '../editor/SpreadStrip';
import { SpreadProperties } from '../editor/SpreadProperties';
import { CameraClocksDialog } from '../photos/CameraClocksDialog';
import { checkMissing, relinkMissing, replaceSelectedWithEdited } from '../photos/fileOps';
import { PhotosPanel } from '../photos/PhotosPanel';
import { useFaces } from '../photos/useFaces';
import { startImport, useImport } from '../photos/useImport';
import { LabProfilesDialog } from '../project/LabProfilesDialog';
import { createPackage, listenToPackages, openPackage } from '../project/packageStore';
import { PackageStatus } from '../project/PackageStatus';
import { NewProjectDialog } from '../project/NewProjectDialog';
import { useProjectStore, type SaveState } from '../project/store';
import { useProjectFile } from '../project/useProjectFile';
import { isTyping } from '../lib/keys';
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

export function AppShell(): JSX.Element {
  const [version, setVersion] = useState<string>();
  const [left, setLeft] = useState(true);
  const [right, setRight] = useState(true);
  const [bottom, setBottom] = useState(true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [profiles, setProfiles] = useState<LabProfile[]>();
  const [newOpen, setNewOpen] = useState(false);
  const [clocksOpen, setClocksOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const project = useProjectStore((s) => s.project);
  const save = useProjectStore((s) => s.save);
  const loads = useProjectStore((s) => s.loads);
  const file = useProjectFile();
  const [dragging, setDragging] = useState(false);
  useImport();
  useFaces();

  useEffect(() => {
    void window.api.lab.listProfiles().then(setProfiles);
    loadFonts();
    listenToExports();
    listenToPackages();
  }, []);

  useEffect(() => window.api.project.onOpenRequest((path) => void file.openPath(path)), [file]);

  // Files may have moved since the project was last open (P7); a new project opens at spread 1.
  useEffect(() => {
    if (loads > 0) void checkMissing();
    useEditorStore.getState().setSpread(0);
    useEditorStore.getState().setOverview(false);
  }, [loads]);

  useEffect(() => {
    document.title = project ? `${project.name} — ${strings.appName}` : strings.appName;
  }, [project]);

  const projectProfile = profiles?.find((p) => p.id === project?.lab.profileId);
  const canvas = (() => {
    if (!project || !projectProfile) return undefined;
    try {
      const size = spreadSizeMm(projectProfile, project.lab.productId, project.lab.formatId);
      return { w: size.width, h: size.height };
    } catch {
      return undefined;
    }
  })();
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spreadCount = project?.spreads.length ?? 0;
  const openIndex = Math.min(spreadIndex, Math.max(0, spreadCount - 1));
  const selectedFrameId = useEditorStore((s) => s.selectedFrameId);
  const notice = useEditorStore((s) => s.notice);
  const overview = useEditorStore((s) => s.overview);
  const selectedTextId = useEditorStore((s) => s.selectedTextId);
  const selectedFrameOpen = Boolean(
    (selectedFrameId &&
      project?.spreads[openIndex]?.frames.some((f) => f.id === selectedFrameId && f.photoId)) ||
    (selectedTextId && project?.spreads[openIndex]?.texts.some((t) => t.id === selectedTextId)),
  );

  const create = async (created: Project): Promise<void> => {
    const path = await window.api.project.saveAs(created);
    if (!path) return; // Cancelled: keep the dialog open so nothing typed is lost.
    useProjectStore.getState().load(path, created);
    setNewOpen(false);
  };

  useEffect(() => {
    void window.api.app.getVersion().then(setVersion);
  }, []);

  useActions({
    'view.toggleLeftPanel': () => setLeft((v) => !v),
    'view.toggleRightPanel': () => setRight((v) => !v),
    'view.toggleBottomPanel': () => setBottom((v) => !v),
    'help.shortcuts': () => setShortcutsOpen(true),
    'file.new': () => setNewOpen(true),
    'file.open': () => void file.open(),
    'file.save': () => void file.save(),
    'file.saveAs': () => void file.saveAs(),
    'file.import': () => void startImport(),
    'photo.cameraClocks': () => project && setClocksOpen(true),
    'photo.relink': () => void relinkMissing(),
    'photo.replaceEdited': () => void replaceSelectedWithEdited(),
    'album.autoDesign': () => project && setDesignOpen(true),
    'edit.undo': () =>
      isTyping(document.activeElement) ? document.execCommand('undo') : useProjectStore.getState().undo(),
    'edit.redo': () =>
      isTyping(document.activeElement) ? document.execCommand('redo') : useProjectStore.getState().redo(),
    'view.prevSpread': () => useEditorStore.getState().step(-1, project?.spreads.length ?? 0),
    'view.nextSpread': () => useEditorStore.getState().step(1, project?.spreads.length ?? 0),
    'view.overview': () =>
      project && useEditorStore.getState().setOverview(!useEditorStore.getState().overview),
    'album.addSpread': () => project && addSpreadAfterCurrent(),
    'album.deleteSpread': () => project && deleteCurrentSpread(),
    'layout.saveTemplate': () => project && saveCurrentTemplate(),
    'album.changeFormat': () => project && setFormatOpen(true),
    'lab.profiles': () => setLabOpen(true),
    'file.export': () => project && setExportOpen(true),
    'file.exportPackage': () => project && void createPackage(strings.package.written),
    'file.openPackage': () => void openPackage(file.openPath),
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
    <div
      className="shell"
      onDragOver={(e) => {
        if (!project || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.relatedTarget) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!project) return;
        const paths = [...e.dataTransfer.files].map((f) => window.api.files.pathForFile(f)).filter(Boolean);
        if (paths.length) void startImport(paths);
      }}
    >
      <header className="topbar">
        <span className="topbar-title">{strings.appName}</span>
        {version && (
          <span className="topbar-version" data-testid="app-version">
            v{version}
          </span>
        )}
        {project && (
          <span className="topbar-project" data-testid="project-name">
            {project.name}
          </span>
        )}
        <span className="topbar-spacer" />
        {project && (
          <span className="save-status" data-state={save.kind} data-testid="save-status" role="status">
            {saveLabel(save)}
          </span>
        )}
      </header>

      {left && (
        <Panel area="left" title={strings.panels.photos}>
          <PhotosPanel onCameraClocks={() => setClocksOpen(true)} />
        </Panel>
      )}

      <main className="workspace" aria-label={strings.panels.spread}>
        {!project && (
          <div className="welcome">
            <p className="empty">{strings.empty.spread}</p>
            <div className="welcome-actions">
              <button className="button button-primary" onClick={() => setNewOpen(true)}>
                {strings.actions['file.new']}
              </button>
              <button className="button" onClick={() => void file.open()}>
                {strings.actions['file.open']}
              </button>
            </div>
          </div>
        )}
        {project && canvas && spreadCount > 0 && !overview && (
          <SpreadCanvas project={project} canvas={canvas} index={openIndex} />
        )}
        {project && spreadCount === 0 && !overview && <p className="empty">{strings.editor.noSpreads}</p>}
        {project && canvas && overview && <AlbumOverview project={project} canvas={canvas} />}
        <div className="status-stack">
          <ExportStatus />
          <PackageStatus />
        </div>
        {notice && (
          <div className="editor-notice" role="status" data-testid="editor-notice">
            {notice}
          </div>
        )}
      </main>

      {right && (
        <Panel area="right" title={strings.panels.properties}>
          {project && canvas && <SpreadProperties project={project} canvas={canvas} />}
          {!selectedFrameOpen && <p className="empty">{strings.empty.properties}</p>}
        </Panel>
      )}

      {bottom && (
        <Panel area="bottom" title={strings.panels.spreads}>
          <div className="spreads-panel">
            <div className="spreads-side">
              <SpreadsSummary />
              {project && (
                <button
                  className="link-button"
                  onClick={() => useEditorStore.getState().setOverview(!overview)}
                  data-testid="open-overview"
                >
                  {overview ? strings.overview.back : strings.actions['view.overview']}
                </button>
              )}
            </div>
            {project && canvas && spreadCount > 0 && <SpreadStrip project={project} canvas={canvas} />}
          </div>
        </Panel>
      )}

      {dragging && <div className="drop-overlay">{strings.import.dropHint}</div>}
      {designOpen && projectProfile && (
        <AutoDesignDialog profile={projectProfile} onClose={() => setDesignOpen(false)} />
      )}
      {clocksOpen && project && <CameraClocksDialog onClose={() => setClocksOpen(false)} />}
      {formatOpen && profiles && (
        <ChangeFormatDialog profiles={profiles} onClose={() => setFormatOpen(false)} />
      )}
      {labOpen && profiles && (
        <LabProfilesDialog
          profiles={profiles}
          onSaved={() => void window.api.lab.listProfiles().then(setProfiles)}
          onClose={() => setLabOpen(false)}
        />
      )}
      {exportOpen && project && projectProfile && (
        <ExportDialog
          project={project}
          size={exportSize(projectProfile, project)}
          onClose={() => setExportOpen(false)}
        />
      )}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {newOpen && profiles && (
        <NewProjectDialog
          profiles={profiles}
          onCancel={() => setNewOpen(false)}
          onCreate={(p) => void create(p)}
        />
      )}
    </div>
  );
}
