import { contextBridge, ipcRenderer } from 'electron';
import { IpcChannel, type RendererApi } from '@shared/ipc';

const api: RendererApi = {
  app: {
    getVersion: () => ipcRenderer.invoke(IpcChannel.appGetVersion) as Promise<string>,
  },
  lab: {
    listProfiles: () =>
      ipcRenderer.invoke(IpcChannel.labListProfiles) as ReturnType<RendererApi['lab']['listProfiles']>,
  },
};

contextBridge.exposeInMainWorld('api', api);
