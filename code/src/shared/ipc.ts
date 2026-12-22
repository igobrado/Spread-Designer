/** API exposed by the preload script on `window.api`. Every renderer ↔ main call goes through here. */
export interface RendererApi {
  app: {
    getVersion(): Promise<string>;
  };
}

/** IPC channel names, shared by main and preload. */
export const IpcChannel = {
  appGetVersion: 'app:get-version',
} as const;
