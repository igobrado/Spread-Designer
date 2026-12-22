import type { Session } from 'electron';

/** Renderer isolation required by CLAUDE.md. Every BrowserWindow must spread these preferences. */
export const secureWebPreferences = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
} as const;

/** Permissions the renderer may use: only reading the installed font list (T1). */
const ALLOWED_PERMISSIONS = new Set(['local-fonts']);

/** Electron grants every permission by default; this denies all but ALLOWED_PERMISSIONS. */
export function restrictPermissions(session: Session): void {
  session.setPermissionRequestHandler((_wc, permission, callback) =>
    callback(ALLOWED_PERMISSIONS.has(permission)),
  );
  session.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.has(permission));
}
