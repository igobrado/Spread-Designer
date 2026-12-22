import { useEffect } from 'react';
import type { FaceBox } from '@shared/model';
import { applyFaces } from '@shared/photos';
import { useProjectStore } from '../project/store';

/** Faces arrive one photo at a time; they are stored in batches to keep renders and autosaves few. */
const FLUSH_INTERVAL_MS = 500;

/**
 * Keeps `Photo.faces` filled (A5). Main detects faces after every import by itself; when a
 * project is opened, all its photos are asked for, and those already in the cache answer at once.
 */
export function useFaces(): void {
  const loads = useProjectStore((s) => s.loads);

  useEffect(() => {
    let buffer = new Map<string, FaceBox[]>();
    const flush = (): void => {
      if (buffer.size === 0) return;
      const batch = buffer;
      buffer = new Map();
      useProjectStore.getState().update((project) => applyFaces(project, batch), { record: false });
    };
    const timer = setInterval(flush, FLUSH_INTERVAL_MS);
    const off = window.api.photos.onFacesEvent((event) => buffer.set(event.hash, event.faces));
    return () => {
      off();
      clearInterval(timer);
      flush();
    };
  }, []);

  useEffect(() => {
    const photos = useProjectStore.getState().project?.photos;
    if (loads > 0 && photos?.length)
      window.api.photos.detectFaces([...new Set(photos.map((p) => p.quickHash))]);
  }, [loads]);
}
