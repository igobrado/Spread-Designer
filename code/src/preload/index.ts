import { contextBridge, ipcRenderer } from 'electron';
import type { ActionId } from '@shared/actions';
import { IpcChannel, type OpenedProject, type RendererApi, type ResolvedTheme } from '@shared/ipc';

const api: RendererApi = {
  app: {
    getVersion: () => ipcRenderer.invoke(IpcChannel.appGetVersion) as Promise<string>,
  },
  lab: {
    listProfiles: () =>
      ipcRenderer.invoke(IpcChannel.labListProfiles) as ReturnType<RendererApi['lab']['listProfiles']>,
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
        void listener().finally(() => ipcRenderer.send(IpcChannel.projectFlushed));
      };
      ipcRenderer.on(IpcChannel.projectFlushRequest, handler);
      return () => ipcRenderer.removeListener(IpcChannel.projectFlushRequest, handler);
    },
  },
  theme: {
    get: () => ipcRenderer.invoke(IpcChannel.themeGet) as Promise<ResolvedTheme>,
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
