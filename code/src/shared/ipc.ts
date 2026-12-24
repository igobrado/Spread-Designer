import type { ActionId } from './actions';
import type { ExportEvent, ExportRequest } from './exportProtocol';
import type { FacesEvent, ImportEvent, ImportedPhoto } from './importProtocol';
import type { LabProfile } from './lab';
import type { Project } from './model';
import type { InstallResult, UpdateStatus } from './updates';

export type ResolvedTheme = 'dark' | 'light';

/** Progress of writing or opening a project package (P9). */
export interface PackageProgress {
  phase: 'write' | 'unpack' | 'previews';
  done: number;
  total: number;
}

export interface OpenedProject {
  path: string;
  project: Project;
}

/** A photo's file as main needs it for P7: id to report back, path and size to match. */
export interface PhotoFileRef {
  id: string;
  path: string;
  size: number;
}

export interface ReplaceResult {
  replaced: { id: string; photo: ImportedPhoto }[];
  /** Photos without an edited version next to them. */
  notFound: string[];
  failed: { id: string; path: string; message: string }[];
}

/** API exposed by the preload script on `window.api`. Every renderer ↔ main call goes through here. */
export interface RendererApi {
  app: {
    getVersion(): Promise<string>;
    /** Writes an error the window caught into the local log (G8). */
    logError(message: string): void;
  };
  lab: {
    /** Valid built-in and user lab profiles; invalid files are logged by main. */
    listProfiles(): Promise<LabProfile[]>;
    /** Validates and saves the user's own profile (L3); the errors are the validator's. */
    saveProfile(profile: LabProfile): Promise<{ ok: true; id: string } | { ok: false; errors: string[] }>;
  };
  project: {
    /** Asks where to save and writes the project there. Resolves to the path, or null if cancelled. */
    saveAs(project: Project): Promise<string | null>;
    /** Saves to a path this session opened or created (autosave and Cmd/Ctrl+S). */
    save(path: string, project: Project): Promise<void>;
    /** Shows the open dialog. Resolves to null if cancelled. */
    open(): Promise<OpenedProject | null>;
    openPath(path: string): Promise<OpenedProject>;
    /** Main asks the renderer to open a path (Open Recent, file association). */
    onOpenRequest(listener: (path: string) => void): () => void;
    /** Main asks the renderer to write pending changes (window close, update); reject if that failed. */
    onFlushRequest(listener: () => Promise<void>): () => void;
  };
  photos: {
    /** Imports files or folders; without paths it asks for folders. Resolves to the job id, or null if cancelled. */
    import(paths?: string[]): Promise<number | null>;
    onImportEvent(listener: (event: ImportEvent) => void): () => void;
    /** Queues face detection (A5) for cached photos; results arrive through onFacesEvent. */
    detectFaces(hashes: string[]): void;
    onFacesEvent(listener: (event: FacesEvent) => void): () => void;
    /** Paths from the list that are not readable files. */
    missing(paths: string[]): Promise<string[]>;
    /** Asks for a folder and looks for the given missing photos in it. Null if cancelled. */
    relink(photos: PhotoFileRef[]): Promise<Record<string, string> | null>;
    /** Finds and processes edited versions next to the given photos (P7). */
    replaceWithEdited(photos: PhotoFileRef[]): Promise<ReplaceResult>;
    /** Colour of the cached preview at (x, y), both 0–1, as `#rrggbb`; null if it cannot be read (T2). */
    samplePixel(hash: string, x: number, y: number): Promise<string | null>;
  };
  package: {
    /** Asks where to save and writes the project with all its photos; null if cancelled (P9). */
    create(project: Project): Promise<string | null>;
    /** Asks for a package and a folder, unpacks it and makes previews; resolves to the project file, or null. */
    open(): Promise<string | null>;
    onProgress(listener: (progress: PackageProgress) => void): () => void;
  };
  export: {
    /** Asks for the folder the next export writes to. Resolves to it, or null if cancelled. */
    chooseFolder(): Promise<string | null>;
    /** Starts exporting into the chosen folder (X1–X4); resolves to the job id once queued. */
    start(request: ExportRequest): Promise<number>;
    onEvent(listener: (event: ExportEvent) => void): () => void;
    /** Opens the last export folder in Finder or Explorer. */
    openFolder(): Promise<void>;
  };
  updates: {
    onStatus(listener: (status: UpdateStatus) => void): () => void;
    /** Saves the project, then restarts into the downloaded version (Windows). */
    install(): Promise<InstallResult>;
    /** Opens the download of the new version in the browser (macOS). */
    download(): Promise<void>;
  };
  files: {
    /** Absolute path of a file dropped onto the window. */
    pathForFile(file: File): string;
  };
  theme: {
    /** Resolved theme: the user's choice, or the OS setting when the choice is "system". */
    get(): Promise<ResolvedTheme>;
    /** Sets and remembers the user's choice, as View › Theme does. */
    set(theme: ResolvedTheme): Promise<void>;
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
  appLogError: 'app:log-error',
  labListProfiles: 'lab:list-profiles',
  labSaveProfile: 'lab:save-profile',
  actionRun: 'action:run',
  themeGet: 'theme:get',
  themeSet: 'theme:set',
  themeChanged: 'theme:changed',
  projectSaveAs: 'project:save-as',
  projectSave: 'project:save',
  projectOpen: 'project:open',
  projectOpenPath: 'project:open-path',
  projectOpenRequest: 'project:open-request',
  projectFlushRequest: 'project:flush-request',
  projectFlushed: 'project:flushed',
  photosImport: 'photos:import',
  photosImportEvent: 'photos:import-event',
  photosDetectFaces: 'photos:detect-faces',
  photosFacesEvent: 'photos:faces-event',
  photosMissing: 'photos:missing',
  photosRelink: 'photos:relink',
  photosReplaceEdited: 'photos:replace-edited',
  photosSamplePixel: 'photos:sample-pixel',
  packageCreate: 'package:create',
  packageOpen: 'package:open',
  packageProgress: 'package:progress',
  exportChooseFolder: 'export:choose-folder',
  exportStart: 'export:start',
  exportEvent: 'export:event',
  exportOpenFolder: 'export:open-folder',
  updateStatus: 'update:status',
  updateInstall: 'update:install',
  updateDownload: 'update:download',
} as const;
