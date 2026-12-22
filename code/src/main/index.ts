import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { IpcChannel } from '@shared/ipc';
import { loadLabProfiles } from './labProfiles';
import { secureWebPreferences } from './security';

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'Spread Designer',
    webPreferences: {
      ...secureWebPreferences,
      preload: join(__dirname, '../preload/index.cjs'),
    },
  });

  window.once('ready-to-show', () => window.show());

  // Links open in the system browser, never inside the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (!app.isPackaged && devUrl) {
    void window.loadURL(devUrl);
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'));
  }
  return window;
}

/** Built-in resources live next to the app in development and in process.resourcesPath when packaged. */
function resourcesDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'resources') : join(app.getAppPath(), 'resources');
}

function registerIpc(): void {
  ipcMain.handle(IpcChannel.appGetVersion, () => app.getVersion());
  ipcMain.handle(IpcChannel.labListProfiles, async () => {
    const { profiles, errors } = await loadLabProfiles({
      builtin: join(resourcesDir(), 'presets'),
      user: join(app.getPath('userData'), 'lab-profiles'),
    });
    for (const e of errors) console.error(`Lab profile ${e.file} is invalid:\n  ${e.errors.join('\n  ')}`);
    return profiles;
  });
}

void app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
