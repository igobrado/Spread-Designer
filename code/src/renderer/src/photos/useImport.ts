import { useEffect } from 'react';
import type { ImportedPhoto, ImportSource } from '@shared/importProtocol';
import { addImportedPhotos } from '@shared/photos';
import { useProjectStore } from '../project/store';
import { useImportStore } from './importStore';

/** Photos are added in batches so 1000 arriving photos cause a few renders, not 1000. */
const FLUSH_INTERVAL_MS = 200;

export function useImport(): void {
  useEffect(() => {
    let buffer: ImportedPhoto[] = [];
    const flush = (): void => {
      if (buffer.length === 0) return;
      const batch = buffer;
      buffer = [];
      useProjectStore.getState().update((project) => addImportedPhotos(project, batch), { record: false });
    };
    const timer = setInterval(flush, FLUSH_INTERVAL_MS);
    const off = window.api.photos.onImportEvent((event) => {
      const status = useImportStore.getState();
      switch (event.type) {
        case 'started':
          status.started(event.total);
          break;
        case 'photo':
          buffer.push(event.photo);
          status.progressed();
          break;
        case 'failed':
          status.progressed({ path: event.path, message: event.message });
          break;
        case 'finished':
          flush();
          status.finished();
          break;
      }
    });
    return () => {
      off();
      clearInterval(timer);
      flush();
    };
  }, []);
}

/** Starts an import of dropped files, or asks for photos or for folders. */
export async function startImport(from: ImportSource): Promise<void> {
  if (!useProjectStore.getState().project) return;
  await window.api.photos.import(from);
}
