import { contextBridge, ipcRenderer } from 'electron';
import type { ActionId } from '@shared/actions';
import { IpcChannel, type RendererApi, type ResolvedTheme } from '@shared/ipc';

const api: RendererApi = {
  app: {
    getVersion: () => ipcRenderer.invoke(IpcChannel.appGetVersion) as Promise<string>,
  },
  lab: {
    listProfiles: () =>
      ipcRenderer.invoke(IpcChannel.labListProfiles) as ReturnType<RendererApi['lab']['listProfiles']>,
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
