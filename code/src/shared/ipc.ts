import type { ActionId } from './actions';
import type { LabProfile } from './lab';

export type ResolvedTheme = 'dark' | 'light';

/** API exposed by the preload script on `window.api`. Every renderer ↔ main call goes through here. */
export interface RendererApi {
  app: {
    getVersion(): Promise<string>;
  };
  lab: {
    /** Valid built-in and user lab profiles; invalid files are logged by main. */
    listProfiles(): Promise<LabProfile[]>;
  };
  theme: {
    /** Resolved theme: the user's choice, or the OS setting when the choice is "system". */
    get(): Promise<ResolvedTheme>;
    onChange(listener: (theme: ResolvedTheme) => void): () => void;
  };
  actions: {
    /** Subscribes to actions chosen from the app menu or its accelerators. Returns an unsubscribe function. */
    onRun(listener: (id: ActionId) => void): () => void;
  };
  platform: string;
}

/** IPC channel names, shared by main and preload. */
export const IpcChannel = {
  appGetVersion: 'app:get-version',
  labListProfiles: 'lab:list-profiles',
  actionRun: 'action:run',
  themeGet: 'theme:get',
  themeChanged: 'theme:changed',
} as const;
