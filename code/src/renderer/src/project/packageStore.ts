import { create } from 'zustand';
import type { PackageProgress } from '@shared/ipc';
import { useProjectStore } from './store';

interface PackageState {
  /** Writing or opening a package is in progress. */
  busy: boolean;
  progress: PackageProgress | undefined;
  /** Result or error to show when done. */
  message: { kind: 'done' | 'error'; text: string } | undefined;
}

/** State of writing or opening a project package (P9). */
export const usePackageStore = create<PackageState>(() => ({
  busy: false,
  progress: undefined,
  message: undefined,
}));

let subscribed = false;

export function listenToPackages(): void {
  if (subscribed) return;
  subscribed = true;
  window.api.package.onProgress((progress) => usePackageStore.setState({ progress }));
}

const messageOf = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  );

async function run(task: () => Promise<string | undefined>): Promise<void> {
  if (usePackageStore.getState().busy) return;
  usePackageStore.setState({ busy: true, progress: undefined, message: undefined });
  try {
    const done = await task();
    usePackageStore.setState({ message: done ? { kind: 'done', text: done } : undefined });
  } catch (error) {
    usePackageStore.setState({ message: { kind: 'error', text: messageOf(error) } });
  } finally {
    usePackageStore.setState({ busy: false, progress: undefined });
  }
}

/** Writes the open project and all its photos into one ZIP. */
export function createPackage(doneText: string): Promise<void> {
  return run(async () => {
    const project = useProjectStore.getState().project;
    if (!project) return undefined;
    const path = await window.api.package.create(project);
    return path ? doneText : undefined;
  });
}

/** Unpacks a package into a folder the user picks and opens its project. */
export function openPackage(open: (path: string) => Promise<void>): Promise<void> {
  return run(async () => {
    const file = await window.api.package.open();
    if (file) await open(file);
    return undefined;
  });
}
