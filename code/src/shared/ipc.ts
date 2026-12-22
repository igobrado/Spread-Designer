import type { LabProfile } from './lab';

/** API exposed by the preload script on `window.api`. Every renderer ↔ main call goes through here. */
export interface RendererApi {
  app: {
    getVersion(): Promise<string>;
  };
  lab: {
    /** Valid built-in and user lab profiles; invalid files are logged by main. */
    listProfiles(): Promise<LabProfile[]>;
  };
}

/** IPC channel names, shared by main and preload. */
export const IpcChannel = {
  appGetVersion: 'app:get-version',
  labListProfiles: 'lab:list-profiles',
} as const;
