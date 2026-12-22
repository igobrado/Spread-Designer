import { resolve } from 'node:path';
import { dialog, ipcMain, type BrowserWindow } from 'electron';
import { IpcChannel, type OpenedProject } from '@shared/ipc';
import type { Project } from '@shared/model';
import { PROJECT_EXTENSION, projectFileName } from '@shared/project';
import { strings } from '@shared/strings';
import { discardRecovery, loadProject, saveProject, snapshotIfDue } from './projectFile';

interface ProjectIpcDeps {
  getWindow(): BrowserWindow | undefined;
  defaultDir(): string;
  onOpened(path: string): void;
}

const filters = [{ name: strings.project.fileFilter, extensions: [PROJECT_EXTENSION] }];

/**
 * The renderer may only save to files the user picked in a dialog or opened this session,
 * so a compromised renderer cannot write anywhere on disk.
 */
const allowedPaths = new Set<string>();

async function open(path: string, deps: ProjectIpcDeps): Promise<OpenedProject> {
  const file = resolve(path);
  const { project, recovered } = await loadProject(file);
  let result = project;
  if (recovered) {
    const window = deps.getWindow();
    const options = {
      type: 'question' as const,
      title: strings.project.recoverTitle,
      message: strings.project.recoverTitle,
      detail: `${strings.project.recoverMessage}\n${recovered.savedAt.toLocaleString()}`,
      buttons: [strings.project.recoverUse, strings.project.recoverKeep],
      defaultId: 0,
      cancelId: 1,
    };
    const { response } = window
      ? await dialog.showMessageBox(window, options)
      : await dialog.showMessageBox(options);
    if (response === 0) {
      result = recovered.project;
      await saveProject(file, result);
    }
    await discardRecovery(file);
  }
  allowedPaths.add(file);
  deps.onOpened(file);
  return { path: file, project: result };
}

export function registerProjectIpc(deps: ProjectIpcDeps): void {
  ipcMain.handle(IpcChannel.projectSaveAs, async (_e, project: Project) => {
    const window = deps.getWindow();
    const options = {
      title: strings.project.saveTitle,
      defaultPath: resolve(deps.defaultDir(), projectFileName(project.name)),
      filters,
    };
    const { canceled, filePath } = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options);
    if (canceled || !filePath) return null;
    const file = resolve(filePath);
    await saveProject(file, project);
    allowedPaths.add(file);
    deps.onOpened(file);
    return file;
  });

  ipcMain.handle(IpcChannel.projectSave, async (_e, path: string, project: Project) => {
    const file = resolve(path);
    if (!allowedPaths.has(file)) throw new Error('Saving is only allowed to an opened or created project');
    await saveProject(file, project);
    await snapshotIfDue(file);
  });

  ipcMain.handle(IpcChannel.projectOpen, async () => {
    const window = deps.getWindow();
    const options = {
      title: strings.project.openTitle,
      defaultPath: deps.defaultDir(),
      filters,
      properties: ['openFile' as const],
    };
    const { canceled, filePaths } = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options);
    const [path] = filePaths;
    if (canceled || !path) return null;
    return open(path, deps);
  });

  // Paths come from Open Recent, which main itself put in the menu.
  ipcMain.handle(IpcChannel.projectOpenPath, (_e, path: string) => open(path, deps));
}
