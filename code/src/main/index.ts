import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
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
import type { ExportRequest } from '@shared/exportProtocol';
import { exportSize, fileStem, outputSize, planPdf, planSpread } from '@shared/exportPlan';
import { PACKAGE_EXTENSION } from '@shared/projectPackage';
import type { Project } from '@shared/model';
import { isPdf } from '@shared/exportProtocol';
import { CACHE_KEY_PATTERN, FACE_MODEL_FILE, isImportable } from '@shared/importProtocol';
import type { LabProfile } from '@shared/lab';
import {
  IpcChannel,
  type PackageProgress,
  type PhotoFileRef,
  type ReplaceResult,
  type ResolvedTheme,
} from '@shared/ipc';
import { strings } from '@shared/strings';
import { handleImageScheme, registerImageScheme } from './imageProtocol';
import { ExportService, type ExportWorkerLike } from './exportService';
import { freeFolder, readPackage, writePackage } from './projectPackage';
import { readProject, saveProject } from './projectFile';
import { ImportService, type WorkerLike } from './importService';
import { findEditedVersions, findRelinks, missingPaths } from './relink';
import { loadLabProfiles, saveUserProfile } from './labProfiles';
import { logRendererError, logWarning, setupLogging, showLogs } from './logging';
import { buildMenu } from './menu';
import { samplePixel } from './samplePixel';
import { restrictPermissions, secureWebPreferences } from './security';
import { registerProjectIpc } from './projectIpc';
import { addRecent, readSettings, writeSettings, type AppSettings } from './settings';

// Tests run against a throwaway profile folder so they never touch real settings or projects.
const userDataOverride = process.env['SD_USER_DATA_DIR'];
if (userDataOverride) app.setPath('userData', userDataOverride);
setupLogging();

registerImageScheme();

let mainWindow: BrowserWindow | undefined;
let importService: ImportService | undefined;
let exportService: ExportService | undefined;
/** Folder chosen for the next export; the renderer cannot write anywhere else. */
let exportFolder: string | undefined;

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

/** The user's choice, from the menu or the top bar. */
function setTheme(theme: ThemeSource): void {
  settings = { ...settings, theme };
  applyTheme(theme);
  void writeSettings(settingsFile(), settings);
}

function installMenu(): void {
  Menu.setApplicationMenu(
    buildMenu({
      getWindow: () => mainWindow,
      getTheme: () => settings.theme,
      setTheme,
      getRecent: () => settings.recent,
      openRecent: (path) => mainWindow?.webContents.send(IpcChannel.projectOpenRequest, path),
      inMain: { 'help.showLogs': showLogs },
    }),
  );
}

function rememberRecent(path: string): void {
  settings = { ...settings, recent: addRecent(settings.recent, path) };
  app.addRecentDocument(path);
  void writeSettings(settingsFile(), settings);
  installMenu();
}

/** The user is quitting, not just closing the window (macOS keeps the app running without one). */
let quitting = false;
app.on('before-quit', () => {
  quitting = true;
});

/** Lets the renderer write pending changes before the window closes (at most 3 s). */
function flushBeforeClose(window: BrowserWindow): void {
  let flushed = false;
  window.on('close', (event) => {
    if (flushed) return;
    event.preventDefault();
    const done = (): void => {
      if (flushed) return;
      flushed = true;
      // Holding the window open cancelled the quit, so ask for it again.
      if (quitting) app.quit();
      else window.close();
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
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1d1d1f' : '#f4f4f2',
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

/** A few workers: each spread needs a few hundred MB while it is put together. */
const exportWorkerCount = (): number => Math.max(1, Math.min(4, availableParallelism() - 1));

function getExportService(): ExportService {
  exportService ??= new ExportService({
    spawn: () =>
      utilityProcess.fork(join(__dirname, 'exportWorker.js'), [], {
        serviceName: 'Album export',
      }) as unknown as ExportWorkerLike,
    workerCount: exportWorkerCount(),
    emit: (event) => {
      if (event.type === 'spread-failed')
        logWarning(`Export of spread ${event.number} failed: ${event.message}`);
      if (event.type === 'failed') logWarning(`Export failed: ${event.message}`);
      mainWindow?.webContents.send(IpcChannel.exportEvent, event);
    },
    removeDir: (dir) => rm(dir, { recursive: true, force: true }),
  });
  return exportService;
}

async function profileById(id: string): Promise<LabProfile | undefined> {
  const { profiles } = await loadLabProfiles({
    builtin: join(resourcesDir(), 'presets'),
    user: join(app.getPath('userData'), 'lab-profiles'),
  });
  return profiles.find((p) => p.id === id);
}

function registerExportIpc(): void {
  ipcMain.handle(IpcChannel.exportChooseFolder, async () => {
    const options = {
      title: strings.export.chooseFolder,
      buttonLabel: strings.export.choose,
      defaultPath: exportFolder ?? app.getPath('documents'),
      properties: ['openDirectory' as const, 'createDirectory' as const],
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);
    const folder = result.filePaths[0];
    if (result.canceled || !folder) return null;
    exportFolder = folder;
    return folder;
  });
  ipcMain.handle(IpcChannel.exportStart, async (_e, request: ExportRequest) => {
    const folder = exportFolder;
    if (!folder) throw new Error('No export folder chosen');
    const { project, settings } = request;
    const profile = await profileById(project.lab.profileId);
    if (!profile) throw new Error(strings.export.noProfile);
    const size = outputSize(exportSize(profile, project), settings);
    // A PDF's spreads are JPEGs in a temporary folder until the PDF is written.
    const pdf = isPdf(settings.fileType);
    const spreadsDir = pdf ? await mkdtemp(join(app.getPath('temp'), 'sd-export-')) : folder;
    const plans = project.spreads.map((spread, i) => {
      const plan = planSpread(project, i, size, settings, spreadsDir, join);
      const text = request.text[spread.id];
      return text ? { ...plan, text } : plan;
    });
    return getExportService().start(
      plans,
      folder,
      pdf
        ? {
            tempDir: spreadsDir,
            plan: (images) => planPdf(project, size, settings, folder, images, join),
          }
        : undefined,
    );
  });
  ipcMain.handle(IpcChannel.exportOpenFolder, async () => {
    if (exportFolder) await shell.openPath(exportFolder);
  });
}

/** Sends package progress at most every 100 ms, and always the last step. */
function packageProgress(phase: PackageProgress['phase']): (done: number, total: number) => void {
  let last = 0;
  return (done, total) => {
    const now = Date.now();
    if (done < total && now - last < 100) return;
    last = now;
    mainWindow?.webContents.send(IpcChannel.packageProgress, { phase, done, total });
  };
}

const PREVIEW_BATCH = 16;

/**
 * Makes the cache (thumbnails, previews) for an unpacked project's photos, which a new computer
 * does not have, and stores any photo whose identity changed on the way.
 */
async function preparePackagedProject(file: string): Promise<void> {
  const project = await readProject(file);
  const report = packageProgress('previews');
  const photos = [...project.photos];
  let changed = false;
  for (let i = 0; i < photos.length; i += PREVIEW_BATCH) {
    const batch = photos.slice(i, i + PREVIEW_BATCH);
    const results = await getImportService().process(batch.map((p) => p.path));
    results.forEach((r, j) => {
      const photo = photos[i + j];
      if (!photo || !r.ok || r.photo.quickHash === photo.quickHash) return;
      const { quickHash, size, mtime, widthPx, heightPx } = r.photo;
      photos[i + j] = { ...photo, quickHash, size, mtime, widthPx, heightPx };
      changed = true;
    });
    report(Math.min(i + PREVIEW_BATCH, photos.length), photos.length);
  }
  if (!changed) return;
  // The file keeps its relative paths; only the changed photos' identity is written back.
  const byId = new Map(photos.map((p) => [p.id, p]));
  const raw = JSON.parse(await readFile(file, 'utf-8')) as Project;
  await saveProject(file, {
    ...raw,
    photos: raw.photos.map((p) => {
      const next = byId.get(p.id);
      return next ? { ...next, path: p.path } : p;
    }),
  });
}

function registerPackageIpc(): void {
  ipcMain.handle(IpcChannel.packageCreate, async (_e, project: Project) => {
    const options = {
      title: strings.package.saveTitle,
      defaultPath: join(app.getPath('documents'), `${fileStem(project.name)}.${PACKAGE_EXTENSION}`),
      filters: [{ name: strings.package.fileFilter, extensions: [PACKAGE_EXTENSION] }],
    };
    const { canceled, filePath } = mainWindow
      ? await dialog.showSaveDialog(mainWindow, options)
      : await dialog.showSaveDialog(options);
    if (canceled || !filePath) return null;
    await writePackage(project, filePath, packageProgress('write'));
    return filePath;
  });
  ipcMain.handle(IpcChannel.packageOpen, async () => {
    const pick = {
      title: strings.package.openTitle,
      defaultPath: app.getPath('documents'),
      filters: [{ name: strings.package.fileFilter, extensions: [PACKAGE_EXTENSION] }],
      properties: ['openFile' as const],
    };
    const chosen = mainWindow
      ? await dialog.showOpenDialog(mainWindow, pick)
      : await dialog.showOpenDialog(pick);
    const zip = chosen.filePaths[0];
    if (chosen.canceled || !zip) return null;
    const where = {
      title: strings.package.chooseFolder,
      buttonLabel: strings.package.choose,
      defaultPath: app.getPath('documents'),
      properties: ['openDirectory' as const, 'createDirectory' as const],
    };
    const target = mainWindow
      ? await dialog.showOpenDialog(mainWindow, where)
      : await dialog.showOpenDialog(where);
    const parent = target.filePaths[0];
    if (target.canceled || !parent) return null;
    const folder = await freeFolder(parent, basename(zip).replace(/\.zip$/i, ''));
    const file = await readPackage(zip, folder, packageProgress('unpack'));
    await preparePackagedProject(file);
    return file;
  });
}

function registerIpc(): void {
  registerExportIpc();
  registerPackageIpc();
  ipcMain.handle(IpcChannel.appGetVersion, () => app.getVersion());
  ipcMain.on(IpcChannel.appLogError, (_e, message: unknown) => logRendererError(message));
  ipcMain.handle(IpcChannel.themeGet, () => resolvedTheme());
  ipcMain.handle(IpcChannel.themeSet, (_e, theme: unknown) => {
    if (theme !== 'light' && theme !== 'dark') return;
    setTheme(theme);
    installMenu(); // moves the mark in View › Theme
  });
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

app.on('will-quit', () => {
  importService?.dispose();
  exportService?.dispose();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
