import { useEffect, useState, type JSX, type ReactNode } from 'react';
import { labProfiles, slidesOf } from '@shared/carousel';
import { exportSize } from '@shared/exportPlan';
import { chosenProduct, chosenSizeMm, type LabProfile } from '@shared/lab';
import type { Project } from '@shared/model';
import { photoUsage } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { AlbumOverview } from '../album/AlbumOverview';
import { AutoDesignDialog } from '../album/AutoDesignDialog';
import { ChangeFormatDialog } from '../album/ChangeFormatDialog';
import { ReviewPanel } from '../album/ReviewPanel';
import { ExportDialog } from '../export/ExportDialog';
import { listenToExports } from '../export/exportStore';
import { ExportStatus } from '../export/ExportStatus';
import { useEditorStore } from '../editor/editorStore';
import {
  addSpreadAfterCurrent,
  albumOnly,
  deleteCurrentSpread,
  saveCurrentTemplate,
} from '../editor/commands';
import { loadFonts } from '../editor/fonts';
import { CameraClocksDialog } from '../photos/CameraClocksDialog';
import { checkMissing, relinkMissing, replaceSelectedWithEdited } from '../photos/fileOps';
import { LibraryPanel, PhotoInfo, PhotoLibrary } from '../photos/PhotoLibrary';
import { PhotoNotices } from '../photos/PhotoNotices';
import { RemovePhotosDialog } from '../photos/RemovePhotos';
import { removeFromProject, selectedPhotos } from '../photos/removal';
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
import { DesignView } from './DesignView';
import { ShortcutsDialog } from './ShortcutsDialog';
import { SidePanel } from './SidePanel';
import { TopBar } from './TopBar';
import { UpdateNotice } from './UpdateNotice';
import { listenToUpdates } from './updateStore';
import { useActions } from './useActions';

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
  const [removing, setRemoving] = useState<{ ids: ReadonlySet<string>; used: number }>();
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
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spreadCount = project?.spreads.length ?? 0;
  const layoutsPossible = spreadCount > 0 && slidesOf(project) === undefined;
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

  /** The right panel holds the inspector or, in Design, the layouts; hiding it closes both. */
  const layoutsInPanel = useEditorStore((s) => s.layoutsShown) && module === 'design' && layoutsPossible;
  const rightShown = inspectorShown || layoutsInPanel;
  const toggleRightPanel = (): void => {
    if (layoutsInPanel) useEditorStore.getState().toggleLayouts();
    setInspectorShown(!rightShown);
  };

  /** Removes the selected photos from the project; asks first when the album would change. */
  const askRemovePhotos = (): void => {
    // Only where the photos, and so the selection, can be seen.
    if (!project || !canvas || !(module === 'library' || (module === 'design' && photosShown))) return;
    const photos = selectedPhotos();
    if (photos.length === 0) return useEditorStore.getState().showNotice(strings.removePhotos.selectFirst);
    const usage = photoUsage(project);
    const ids = new Set(photos.map((p) => p.id));
    const used = photos.filter((p) => usage.has(p.id)).length;
    if (used > 0) setRemoving({ ids, used });
    else removeFromProject(ids, canvas);
  };

  useActions({
    'view.toggleLeftPanel': () => setPhotosShown((v) => !v),
    'view.toggleRightPanel': toggleRightPanel,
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
    'photo.remove': askRemovePhotos,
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
            <PhotoLibrary onRemove={askRemovePhotos} />
            {overlays}
          </main>
          {inspectorShown && (
            <SidePanel side="right" label={strings.panels.info} testId="panel-inspector">
              <PhotoInfo canvas={canvas} />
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
      <DesignView
        project={project}
        canvas={canvas}
        index={openIndex}
        slideRange={projectProfile && chosenProduct(projectProfile, project.lab)?.spreads}
        photosShown={photosShown}
        inspectorShown={inspectorShown}
        spreadsShown={spreadsShown}
        onAutoDesign={() => setDesignOpen(true)}
        onRemovePhotos={askRemovePhotos}
        overlays={overlays}
      />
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
        inspectorShown={rightShown}
        onTogglePhotos={() => setPhotosShown((v) => !v)}
        onToggleInspector={toggleRightPanel}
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
      {removing && canvas && (
        <RemovePhotosDialog
          {...removing}
          onClose={() => setRemoving(undefined)}
          onRemove={() => {
            removeFromProject(removing.ids, canvas);
            setRemoving(undefined);
          }}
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
