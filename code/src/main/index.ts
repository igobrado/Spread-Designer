import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  session,
  shell,
  utilityProcess,
} from 'electron';
import type { ThemeSource } from '@shared/actions';
import { CACHE_KEY_PATTERN, FACE_MODEL_FILE, isImportable } from '@shared/importProtocol';
import { IpcChannel, type PhotoFileRef, type ReplaceResult, type ResolvedTheme } from '@shared/ipc';
import { strings } from '@shared/strings';
import { handleImageScheme, registerImageScheme } from './imageProtocol';
import { ImportService, type WorkerLike } from './importService';
import { findEditedVersions, findRelinks, missingPaths } from './relink';
import { loadLabProfiles, saveUserProfile } from './labProfiles';
import { buildMenu } from './menu';
import { samplePixel } from './samplePixel';
import { restrictPermissions, secureWebPreferences } from './security';
import { registerProjectIpc } from './projectIpc';
import { addRecent, readSettings, writeSettings, type AppSettings } from './settings';

// Tests run against a throwaway profile folder so they never touch real settings or projects.
const userDataOverride = process.env['SD_USER_DATA_DIR'];
if (userDataOverride) app.setPath('userData', userDataOverride);

registerImageScheme();

let mainWindow: BrowserWindow | undefined;
let importService: ImportService | undefined;

const cacheDir = (): string => join(app.getPath('userData'), 'cache');

/** One worker per core, leaving one for the UI; at least one. */
const importWorkerCount = (): number => Math.max(1, availableParallelism() - 1);
let settings: AppSettings;

const settingsFile = (): string => join(app.getPath('userData'), 'settings.json');

const resolvedTheme = (): ResolvedTheme => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light');

function applyTheme(theme: ThemeSource): void {
  // themeSource styles native menus and dialogs; the renderer gets the resolved theme explicitly,
  // because prefers-color-scheme does not follow themeSource on every platform (e.g. Linux/WSLg).
  nativeTheme.themeSource = theme;
  mainWindow?.webContents.send(IpcChannel.themeChanged, resolvedTheme());
}

function installMenu(): void {
  Menu.setApplicationMenu(
    buildMenu({
      getWindow: () => mainWindow,
      getTheme: () => settings.theme,
      setTheme: (theme) => {
        settings = { ...settings, theme };
        applyTheme(theme);
        void writeSettings(settingsFile(), settings);
      },
      getRecent: () => settings.recent,
      openRecent: (path) => mainWindow?.webContents.send(IpcChannel.projectOpenRequest, path),
    }),
  );
}

function rememberRecent(path: string): void {
  settings = { ...settings, recent: addRecent(settings.recent, path) };
  app.addRecentDocument(path);
  void writeSettings(settingsFile(), settings);
  installMenu();
}

/** Lets the renderer write pending changes before the window closes (at most 3 s). */
function flushBeforeClose(window: BrowserWindow): void {
  let flushed = false;
  window.on('close', (event) => {
    if (flushed) return;
    event.preventDefault();
    const done = (): void => {
      if (flushed) return;
      flushed = true;
      window.close();
    };
    ipcMain.once(IpcChannel.projectFlushed, done);
    setTimeout(done, 3000);
    window.webContents.send(IpcChannel.projectFlushRequest);
  });
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    // Matches --color-bg so the window never flashes the wrong colour before the UI paints.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f1f1f' : '#ececec',
    title: strings.appName,
    webPreferences: {
      ...secureWebPreferences,
      preload: join(__dirname, '../preload/index.cjs'),
    },
  });

  window.once('ready-to-show', () => window.show());
  flushBeforeClose(window);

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

function getImportService(): ImportService {
  importService ??= new ImportService({
    spawn: () =>
      utilityProcess.fork(join(__dirname, 'importWorker.js'), [], {
        serviceName: 'Photo import',
      }) as unknown as WorkerLike,
    cacheDir: cacheDir(),
    workerCount: importWorkerCount(),
    emit: (event) => mainWindow?.webContents.send(IpcChannel.photosImportEvent, event),
    faceModelPath: join(resourcesDir(), 'models', FACE_MODEL_FILE),
    emitFaces: (event) => mainWindow?.webContents.send(IpcChannel.photosFacesEvent, event),
  });
  return importService;
}

function registerIpc(): void {
  ipcMain.handle(IpcChannel.appGetVersion, () => app.getVersion());
  ipcMain.handle(IpcChannel.themeGet, () => resolvedTheme());
  ipcMain.handle(IpcChannel.photosImport, async (_e, paths?: string[]) => {
    let chosen = paths;
    if (!chosen) {
      const options = {
        title: strings.import.dialogTitle,
        buttonLabel: strings.import.choose,
        defaultPath: app.getPath('pictures'),
        properties: ['openDirectory' as const, 'multiSelections' as const],
      };
      const result = mainWindow
        ? await dialog.showOpenDialog(mainWindow, options)
        : await dialog.showOpenDialog(options);
      if (result.canceled || result.filePaths.length === 0) return null;
      chosen = result.filePaths;
    }
    return getImportService().start(chosen);
  });
  ipcMain.on(IpcChannel.photosDetectFaces, (_e, hashes: unknown) => {
    if (!Array.isArray(hashes)) return;
    getImportService().detectFaces(
      hashes.filter((h): h is string => typeof h === 'string' && CACHE_KEY_PATTERN.test(h)),
    );
  });
  ipcMain.handle(IpcChannel.photosSamplePixel, (_e, hash: unknown, x: unknown, y: unknown) =>
    samplePixel(cacheDir(), hash, x, y),
  );
  ipcMain.handle(IpcChannel.photosMissing, (_e, paths: string[]) =>
    missingPaths(paths.filter((p) => typeof p === 'string' && isImportable(p))),
  );
  ipcMain.handle(IpcChannel.photosRelink, async (_e, photos: PhotoFileRef[]) => {
    const options = {
      title: strings.relink.dialogTitle,
      buttonLabel: strings.relink.choose,
      properties: ['openDirectory' as const],
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);
    const folder = result.filePaths[0];
    if (result.canceled || !folder) return null;
    return findRelinks(photos, folder);
  });
  ipcMain.handle(
    IpcChannel.photosReplaceEdited,
    async (_e, photos: PhotoFileRef[]): Promise<ReplaceResult> => {
      const edited = await findEditedVersions(photos);
      const ids = Object.keys(edited);
      const processed = await getImportService().process(ids.map((id) => edited[id] as string));
      const out: ReplaceResult = { replaced: [], notFound: [], failed: [] };
      for (const photo of photos) if (!edited[photo.id]) out.notFound.push(photo.id);
      processed.forEach((r, i) => {
        const id = ids[i] as string;
        if (r.ok) out.replaced.push({ id, photo: r.photo });
        else out.failed.push({ id, path: r.path, message: r.message });
      });
      return out;
    },
  );
  registerProjectIpc({
    getWindow: () => mainWindow,
    defaultDir: () => app.getPath('documents'),
    onOpened: rememberRecent,
  });
  ipcMain.handle(IpcChannel.labSaveProfile, (_e, raw: unknown) =>
    saveUserProfile(join(app.getPath('userData'), 'lab-profiles'), raw),
  );
  ipcMain.handle(IpcChannel.labListProfiles, async () => {
    const { profiles, errors } = await loadLabProfiles({
      builtin: join(resourcesDir(), 'presets'),
      user: join(app.getPath('userData'), 'lab-profiles'),
    });
    for (const e of errors) console.error(`Lab profile ${e.file} is invalid:\n  ${e.errors.join('\n  ')}`);
    return profiles;
  });
}

void app.whenReady().then(async () => {
  settings = await readSettings(settingsFile());
  handleImageScheme(cacheDir());
  restrictPermissions(session.defaultSession);
  applyTheme(settings.theme);
  registerIpc();
  installMenu();
  mainWindow = createWindow();
  // The OS switched between light and dark while the theme choice is "system".
  nativeTheme.on('updated', () => mainWindow?.webContents.send(IpcChannel.themeChanged, resolvedTheme()));
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
  });
});

app.on('will-quit', () => importService?.dispose());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
