import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { ActionId } from '@shared/actions';
import type { ExportEvent } from '@shared/exportProtocol';
import type { FacesEvent, ImportEvent } from '@shared/importProtocol';
import {
  IpcChannel,
  type OpenedProject,
  type PackageProgress,
  type RendererApi,
  type ReplaceResult,
  type ResolvedTheme,
} from '@shared/ipc';
import type { InstallResult, UpdateStatus } from '@shared/updates';

const api: RendererApi = {
  app: {
    getVersion: () => ipcRenderer.invoke(IpcChannel.appGetVersion) as Promise<string>,
    logError: (message) => ipcRenderer.send(IpcChannel.appLogError, message),
  },
  lab: {
    listProfiles: () =>
      ipcRenderer.invoke(IpcChannel.labListProfiles) as ReturnType<RendererApi['lab']['listProfiles']>,
    saveProfile: (profile) =>
      ipcRenderer.invoke(IpcChannel.labSaveProfile, profile) as ReturnType<RendererApi['lab']['saveProfile']>,
  },
  project: {
    saveAs: (project) => ipcRenderer.invoke(IpcChannel.projectSaveAs, project) as Promise<string | null>,
    save: (path, project) => ipcRenderer.invoke(IpcChannel.projectSave, path, project) as Promise<void>,
    open: () => ipcRenderer.invoke(IpcChannel.projectOpen) as Promise<OpenedProject | null>,
    openPath: (path) => ipcRenderer.invoke(IpcChannel.projectOpenPath, path) as Promise<OpenedProject>,
    onOpenRequest: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, path: string): void => listener(path);
      ipcRenderer.on(IpcChannel.projectOpenRequest, handler);
      return () => ipcRenderer.removeListener(IpcChannel.projectOpenRequest, handler);
    },
    onFlushRequest: (listener) => {
      const handler = (): void => {
        void listener().then(
          () => ipcRenderer.send(IpcChannel.projectFlushed, true),
          () => ipcRenderer.send(IpcChannel.projectFlushed, false),
        );
      };
      ipcRenderer.on(IpcChannel.projectFlushRequest, handler);
      return () => ipcRenderer.removeListener(IpcChannel.projectFlushRequest, handler);
    },
  },
  photos: {
    import: (paths) => ipcRenderer.invoke(IpcChannel.photosImport, paths) as Promise<number | null>,
    onImportEvent: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, e: ImportEvent): void => listener(e);
      ipcRenderer.on(IpcChannel.photosImportEvent, handler);
      return () => ipcRenderer.removeListener(IpcChannel.photosImportEvent, handler);
    },
    detectFaces: (hashes) => ipcRenderer.send(IpcChannel.photosDetectFaces, hashes),
    onFacesEvent: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, e: FacesEvent): void => listener(e);
      ipcRenderer.on(IpcChannel.photosFacesEvent, handler);
      return () => ipcRenderer.removeListener(IpcChannel.photosFacesEvent, handler);
    },
    missing: (paths) => ipcRenderer.invoke(IpcChannel.photosMissing, paths) as Promise<string[]>,
    relink: (photos) =>
      ipcRenderer.invoke(IpcChannel.photosRelink, photos) as Promise<Record<string, string> | null>,
    replaceWithEdited: (photos) =>
      ipcRenderer.invoke(IpcChannel.photosReplaceEdited, photos) as Promise<ReplaceResult>,
    samplePixel: (hash, x, y) =>
      ipcRenderer.invoke(IpcChannel.photosSamplePixel, hash, x, y) as Promise<string | null>,
  },
  package: {
    create: (project) => ipcRenderer.invoke(IpcChannel.packageCreate, project) as Promise<string | null>,
    open: () => ipcRenderer.invoke(IpcChannel.packageOpen) as Promise<string | null>,
    onProgress: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, p: PackageProgress): void => listener(p);
      ipcRenderer.on(IpcChannel.packageProgress, handler);
      return () => ipcRenderer.removeListener(IpcChannel.packageProgress, handler);
    },
  },
  export: {
    chooseFolder: () => ipcRenderer.invoke(IpcChannel.exportChooseFolder) as Promise<string | null>,
    start: (request) => ipcRenderer.invoke(IpcChannel.exportStart, request) as Promise<number>,
    onEvent: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, e: ExportEvent): void => listener(e);
      ipcRenderer.on(IpcChannel.exportEvent, handler);
      return () => ipcRenderer.removeListener(IpcChannel.exportEvent, handler);
    },
    openFolder: () => ipcRenderer.invoke(IpcChannel.exportOpenFolder) as Promise<void>,
  },
  updates: {
    onStatus: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, s: UpdateStatus): void => listener(s);
      ipcRenderer.on(IpcChannel.updateStatus, handler);
      return () => ipcRenderer.removeListener(IpcChannel.updateStatus, handler);
    },
    install: () => ipcRenderer.invoke(IpcChannel.updateInstall) as Promise<InstallResult>,
    download: () => ipcRenderer.invoke(IpcChannel.updateDownload) as Promise<void>,
  },
  files: {
    pathForFile: (file) => webUtils.getPathForFile(file),
  },
  theme: {
    get: () => ipcRenderer.invoke(IpcChannel.themeGet) as Promise<ResolvedTheme>,
    set: (theme) => ipcRenderer.invoke(IpcChannel.themeSet, theme) as Promise<void>,
    onChange: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, theme: ResolvedTheme): void => listener(theme);
      ipcRenderer.on(IpcChannel.themeChanged, handler);
      return () => ipcRenderer.removeListener(IpcChannel.themeChanged, handler);
    },
  },
  actions: {
    onRun: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, id: ActionId): void => listener(id);
      ipcRenderer.on(IpcChannel.actionRun, handler);
      return () => ipcRenderer.removeListener(IpcChannel.actionRun, handler);
    },
  },
  platform: process.platform,
};

contextBridge.exposeInMainWorld('api', api);
