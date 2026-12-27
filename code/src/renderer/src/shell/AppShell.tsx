import { useEffect, useState, type JSX, type ReactNode } from 'react';
import { labProfiles, slidesOf } from '@shared/carousel';
import { exportSize } from '@shared/exportPlan';
import { chosenProduct, chosenSizeMm, type LabProfile } from '@shared/lab';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { AlbumOverview } from '../album/AlbumOverview';
import { AlbumWarnings } from '../album/SpreadsSummary';
import { AutoDesignDialog } from '../album/AutoDesignDialog';
import { ChangeFormatDialog } from '../album/ChangeFormatDialog';
import { ReviewPanel } from '../album/ReviewPanel';
import { ExportDialog } from '../export/ExportDialog';
import { listenToExports } from '../export/exportStore';
import { ExportStatus } from '../export/ExportStatus';
import { CanvasToolbar } from '../editor/CanvasToolbar';
import { useEditorStore } from '../editor/editorStore';
import {
  addSpreadAfterCurrent,
  albumOnly,
  deleteCurrentSpread,
  saveCurrentTemplate,
} from '../editor/commands';
import { loadFonts } from '../editor/fonts';
import { EmptyAlbum } from '../editor/EmptyAlbum';
import { LayoutBrowser } from '../editor/LayoutBrowser';
import { SpreadCanvas } from '../editor/SpreadCanvas';
import { SpreadStrip } from '../editor/SpreadStrip';
import { SpreadProperties } from '../editor/SpreadProperties';
import { CameraClocksDialog } from '../photos/CameraClocksDialog';
import { checkMissing, relinkMissing, replaceSelectedWithEdited } from '../photos/fileOps';
import { PhotoBrowser } from '../photos/PhotoBrowser';
import { LibraryPanel, PhotoInfo, PhotoLibrary } from '../photos/PhotoLibrary';
import { PhotoNotices } from '../photos/PhotoNotices';
import { usePhotoMarkKeys } from '../photos/usePhotoBrowser';
import { useFaces } from '../photos/useFaces';
import { startImport, useImport } from '../photos/useImport';
import { LabProfilesDialog } from '../project/LabProfilesDialog';
import { createPackage, listenToPackages, openPackage } from '../project/packageStore';
import { PackageStatus } from '../project/PackageStatus';
import { NewProjectDialog } from '../project/NewProjectDialog';
import { useProjectStore } from '../project/store';
import { useProjectFile } from '../project/useProjectFile';
import { isEditingText, isTyping } from '../lib/keys';
import { Icon } from './Icon';
import { ShortcutsDialog } from './ShortcutsDialog';
import { TopBar } from './TopBar';
import { UpdateNotice } from './UpdateNotice';
import { listenToUpdates } from './updateStore';
import { useActions } from './useActions';

function SidePanel(props: {
  side: 'left' | 'right';
  label: string;
  testId: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <aside className={`panel panel-${props.side}`} aria-label={props.label} data-testid={props.testId}>
      {props.children}
    </aside>
  );
}

export function AppShell(): JSX.Element {
  const [version, setVersion] = useState<string>();
  const [photosShown, setPhotosShown] = useState(true);
  const [inspectorShown, setInspectorShown] = useState(true);
  const [spreadsShown, setSpreadsShown] = useState(true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [profiles, setProfiles] = useState<LabProfile[]>();
  const [newOpen, setNewOpen] = useState(false);
  const [clocksOpen, setClocksOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const project = useProjectStore((s) => s.project);
  const loads = useProjectStore((s) => s.loads);
  const file = useProjectFile();
  const [dragging, setDragging] = useState(false);
  useImport();
  useFaces();
  usePhotoMarkKeys();

  useEffect(() => {
    void window.api.lab.listProfiles().then(setProfiles);
    loadFonts();
    listenToExports();
    listenToPackages();
    listenToUpdates();
  }, []);

  useEffect(() => window.api.project.onOpenRequest((path) => void file.openPath(path)), [file]);

  // Files may have moved since the project was last open (P7); a project opens at spread 1.
  useEffect(() => {
    if (loads > 0) void checkMissing();
    useEditorStore.getState().setSpread(0);
    useEditorStore.getState().setModule('design');
  }, [loads]);

  useEffect(() => {
    document.title = project ? `${project.name} — ${strings.appName}` : strings.appName;
  }, [project]);

  useEffect(() => {
    void window.api.app.getVersion().then(setVersion);
  }, []);

  const projectProfile = profiles?.find((p) => p.id === project?.lab.profileId);
  const canvas = (() => {
    if (!project || !projectProfile) return undefined;
    try {
      const size = chosenSizeMm(projectProfile, project.lab);
      return { w: size.width, h: size.height };
    } catch {
      return undefined;
    }
  })();
  const carousel = slidesOf(project) !== undefined;
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spreadCount = project?.spreads.length ?? 0;
  const openIndex = Math.min(spreadIndex, Math.max(0, spreadCount - 1));
  const notice = useEditorStore((s) => s.notice);
  const module = useEditorStore((s) => s.module);
  const setModule = useEditorStore((s) => s.setModule);

  const create = async (created: Project): Promise<void> => {
    const path = await window.api.project.saveAs(created);
    if (!path) return; // Cancelled: keep the dialog open so nothing typed is lost.
    useProjectStore.getState().load(path, created);
    setNewOpen(false);
  };

  useActions({
    'view.toggleLeftPanel': () => setPhotosShown((v) => !v),
    'view.toggleRightPanel': () => setInspectorShown((v) => !v),
    'view.toggleBottomPanel': () => setSpreadsShown((v) => !v),
    'view.library': () => project && setModule('library'),
    'view.design': () => project && setModule('design'),
    'view.review': () => project && !albumOnly() && setModule('review'),
    'help.shortcuts': () => setShortcutsOpen(true),
    'file.new': () => setNewOpen(true),
    'file.open': () => void file.open(),
    'file.save': () => void file.save(),
    'file.saveAs': () => void file.saveAs(),
    'file.import': () => void startImport('files'),
    'file.importFolder': () => void startImport('folders'),
    'photo.cameraClocks': () => project && setClocksOpen(true),
    'photo.relink': () => void relinkMissing(),
    'photo.replaceEdited': () => void replaceSelectedWithEdited(),
    'album.autoDesign': () => project && !albumOnly() && setDesignOpen(true),
    'edit.undo': () =>
      isEditingText(document.activeElement)
        ? document.execCommand('undo')
        : useProjectStore.getState().undo(),
    'edit.redo': () =>
      isEditingText(document.activeElement)
        ? document.execCommand('redo')
        : useProjectStore.getState().redo(),
    'view.prevSpread': () => useEditorStore.getState().step(-1, project?.spreads.length ?? 0),
    'view.nextSpread': () => useEditorStore.getState().step(1, project?.spreads.length ?? 0),
    'view.overview': () => project && !albumOnly() && setModule(module === 'review' ? 'design' : 'review'),
    'album.addSpread': () => canvas && addSpreadAfterCurrent(canvas),
    'album.deleteSpread': () => canvas && deleteCurrentSpread(canvas),
    'layout.saveTemplate': () => project && saveCurrentTemplate(),
    'album.changeFormat': () => project && !albumOnly() && setFormatOpen(true),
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

  /** Background work and notices, in the corner of whichever view is shown. */
  const overlays = (
    <>
      <div className="status-stack">
        <PhotoNotices />
        <ExportStatus />
        <PackageStatus />
        <UpdateNotice />
      </div>
      {notice && (
        <div className="editor-notice" role="status" data-testid="editor-notice">
          {notice}
        </div>
      )}
    </>
  );

  const views = (): ReactNode => {
    if (!project) {
      return (
        <main className="workspace" aria-label={strings.panels.spread}>
          <div className="welcome">
            <span className="welcome-mark">
              <Icon name="album" />
            </span>
            <h1 className="welcome-title">{strings.shell.welcomeTitle}</h1>
            <p className="empty">{strings.shell.welcomeText}</p>
            <div className="welcome-actions">
              <button className="button button-primary" onClick={() => setNewOpen(true)}>
                {strings.actions['file.new']}
              </button>
              <button className="button" onClick={() => void file.open()}>
                {strings.actions['file.open']}
              </button>
              <button className="button" onClick={() => void openPackage(file.openPath)}>
                {strings.shell.openPackage}
              </button>
            </div>
          </div>
          {overlays}
        </main>
      );
    }

    if (module === 'library') {
      return (
        <>
          {photosShown && (
            <SidePanel side="left" label={strings.panels.filters} testId="panel-filters">
              <LibraryPanel onCameraClocks={() => setClocksOpen(true)} />
            </SidePanel>
          )}
          <main className="workspace" aria-label={strings.panels.photos}>
            <PhotoLibrary />
            {overlays}
          </main>
          {inspectorShown && (
            <SidePanel side="right" label={strings.panels.info} testId="panel-inspector">
              <PhotoInfo />
            </SidePanel>
          )}
        </>
      );
    }

    if (module === 'review') {
      return (
        <>
          <main className="workspace" aria-label={strings.overview.title}>
            {canvas && <AlbumOverview project={project} canvas={canvas} />}
            {overlays}
          </main>
          {inspectorShown && (
            <SidePanel side="right" label={strings.panels.review} testId="panel-inspector">
              <ReviewPanel
                project={project}
                profile={projectProfile}
                onExport={() => setExportOpen(true)}
                onPackage={() => void createPackage(strings.package.written)}
                onChangeFormat={() => setFormatOpen(true)}
              />
            </SidePanel>
          )}
        </>
      );
    }

    return (
      <>
        <main className="workspace workspace-design" aria-label={strings.panels.spread}>
          {canvas && (
            <CanvasToolbar
              project={project}
              canvas={canvas}
              slideRange={projectProfile && chosenProduct(projectProfile, project.lab)?.spreads}
            />
          )}
          {canvas && !carousel && spreadCount > 0 && <LayoutBrowser project={project} canvas={canvas} />}
          <div className="canvas-area">
            {canvas && spreadCount > 0 && (
              <SpreadCanvas project={project} canvas={canvas} index={openIndex} />
            )}
            {canvas && spreadCount === 0 && (
              <EmptyAlbum canvas={canvas} onAutoDesign={() => setDesignOpen(true)} />
            )}
            {overlays}
          </div>
          {spreadsShown && canvas && !carousel && spreadCount > 0 && (
            <>
              <AlbumWarnings />
              <SpreadStrip project={project} canvas={canvas} />
            </>
          )}
          {photosShown && <PhotoBrowser onAutoDesign={carousel ? undefined : () => setDesignOpen(true)} />}
        </main>
        {inspectorShown && (
          <SidePanel side="right" label={strings.panels.properties} testId="panel-inspector">
            {canvas && <SpreadProperties project={project} canvas={canvas} />}
          </SidePanel>
        )}
      </>
    );
  };

  return (
    <div
      className="shell"
      data-module={project ? module : 'welcome'}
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
      <TopBar
        version={version}
        profile={projectProfile}
        photosShown={module === 'review' ? undefined : photosShown}
        inspectorShown={inspectorShown}
        onTogglePhotos={() => setPhotosShown((v) => !v)}
        onToggleInspector={() => setInspectorShown((v) => !v)}
        onExport={() => setExportOpen(true)}
      />

      {views()}

      {dragging && <div className="drop-overlay">{strings.import.dropHint}</div>}
      {designOpen && projectProfile && (
        <AutoDesignDialog profile={projectProfile} onClose={() => setDesignOpen(false)} />
      )}
      {clocksOpen && project && <CameraClocksDialog onClose={() => setClocksOpen(false)} />}
      {formatOpen && profiles && (
        <ChangeFormatDialog profiles={labProfiles(profiles)} onClose={() => setFormatOpen(false)} />
      )}
      {labOpen && profiles && (
        <LabProfilesDialog
          profiles={labProfiles(profiles)}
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
