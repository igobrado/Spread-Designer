/** Missing files, relinking and edited versions (P7), on top of the main-process file API. */
import { create } from 'zustand';
import type { PhotoFileRef } from '@shared/ipc';
import type { Photo } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { relinkPhotos, replacePhotoFile } from '@shared/photos';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import { useBrowserStore } from './browserStore';

const t = strings.relink;

interface FileState {
  /** Ids of photos whose file was not found at the last check. */
  missing: ReadonlySet<string>;
  /** Outcome of the last relink or replace, shown until dismissed. */
  message: string | undefined;
  busy: boolean;
  dismiss(): void;
}

export const useFileStore = create<FileState>((set) => ({
  missing: new Set(),
  message: undefined,
  busy: false,
  dismiss: () => set({ message: undefined }),
}));

/** How many of the project's photos are missing: a removed one no longer counts. */
export function useMissingCount(): number {
  const photos = useProjectStore((s) => s.project?.photos);
  const missing = useFileStore((s) => s.missing);
  return missing.size && photos ? photos.filter((p) => missing.has(p.id)).length : 0;
}

const refOf = (p: Photo): PhotoFileRef => ({ id: p.id, path: p.path, size: p.size });

/** Checks every photo's file and remembers which are missing. */
export async function checkMissing(): Promise<void> {
  const project = useProjectStore.getState().project;
  if (!project) return;
  const gone = new Set(await window.api.photos.missing(project.photos.map((p) => p.path)));
  // The project may have changed while main was checking; only keep what still applies.
  const current = useProjectStore.getState().project?.photos ?? [];
  useFileStore.setState({ missing: new Set(current.filter((p) => gone.has(p.path)).map((p) => p.id)) });
}

async function run(task: () => Promise<string | undefined>): Promise<void> {
  if (useFileStore.getState().busy) return;
  useFileStore.setState({ busy: true });
  try {
    const message = await task();
    if (message) useFileStore.setState({ message });
  } catch (error) {
    useFileStore.setState({ message: (error as Error).message });
  } finally {
    useFileStore.setState({ busy: false });
  }
}

/** Asks for a folder and points missing photos at the files found there. */
export function relinkMissing(): Promise<void> {
  return run(async () => {
    const { project, update } = useProjectStore.getState();
    const { missing } = useFileStore.getState();
    if (!project) return undefined;
    if (!project.photos.some((p) => missing.has(p.id))) return t.noneMissing;
    const found = await window.api.photos.relink(project.photos.filter((p) => missing.has(p.id)).map(refOf));
    if (!found) return undefined;
    update((p) => relinkPhotos(p, found));
    await checkMissing();
    const count = Object.keys(found).length;
    if (count === 0) return t.nothingFound;
    const left = useFileStore.getState().missing.size;
    return `${t.relinked} ${count} ${t.relinkedPhotos}` + (left ? ` ${left} ${t.stillMissing}.` : '');
  });
}

/** Swaps the selected photos for their edited versions, keeping frames and crops. */
export function replaceSelectedWithEdited(): Promise<void> {
  return run(async () => {
    const { project, update } = useProjectStore.getState();
    const { selected } = useBrowserStore.getState();
    if (!project) return undefined;
    const targets = project.photos.filter((p) => selected.has(p.id));
    if (targets.length === 0) return t.selectFirst;

    const result = await window.api.photos.replaceWithEdited(targets.map(refOf));
    update((p) => result.replaced.reduce((acc, r) => replacePhotoFile(acc, r.id, r.photo), p));
    await checkMissing();

    const name = (id: string): string => fileName(targets.find((p) => p.id === id)?.path ?? id);
    const parts: string[] = [];
    if (result.replaced.length)
      parts.push(`${t.replaced} ${result.replaced.map((r) => fileName(r.photo.path)).join(', ')}.`);
    if (result.notFound.length) parts.push(`${t.noEdited} ${result.notFound.map(name).join(', ')}.`);
    if (result.failed.length)
      parts.push(`${t.replaceFailed} ${result.failed.map((f) => fileName(f.path)).join(', ')}.`);
    return parts.join(' ');
  });
}
