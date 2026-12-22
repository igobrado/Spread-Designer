/** Renderer isolation required by CLAUDE.md. Every BrowserWindow must spread these preferences. */
export const secureWebPreferences = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
} as const;
