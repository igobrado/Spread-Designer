import { useCallback, useEffect, useMemo, type MouseEvent } from 'react';
import type { Photo } from '@shared/model';
import { filterPhotos, markForKey, markPhotos, photoUsage, rangeIds, sortPhotos } from '@shared/photoBrowser';
import { isTyping } from '../lib/keys';
import { useProjectStore } from '../project/store';
import { useBrowserStore } from './browserStore';

/** Photos in strip order after sort and filters, how often each is used, and click selection. */
export function usePhotoBrowser(): {
  photos: readonly Photo[];
  visible: readonly Photo[];
  usage: ReadonlyMap<string, number>;
  onCellClick(e: MouseEvent, id: string): void;
} {
  const photos = useProjectStore((s) => s.project?.photos);
  const spreads = useProjectStore((s) => s.project?.spreads);
  const offsets = useProjectStore((s) => s.project?.settings.cameraOffsetsSec);
  const sort = useBrowserStore((s) => s.sort);
  const filter = useBrowserStore((s) => s.filter);
  const usage = useMemo(() => photoUsage({ spreads: spreads ?? [] }), [spreads]);
  const visible = useMemo(
    () => filterPhotos(sortPhotos(photos ?? [], sort, offsets), filter, usage),
    [photos, sort, offsets, filter, usage],
  );

  const onCellClick = useCallback(
    (e: MouseEvent, id: string): void => {
      e.stopPropagation();
      const { selected, anchor, select } = useBrowserStore.getState();
      if (e.shiftKey && anchor) {
        select(rangeIds(visible, anchor, id));
      } else if (e.metaKey || e.ctrlKey) {
        const next = new Set(selected);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        select(next, id);
      } else {
        select([id], id);
      }
    },
    [visible],
  );

  return { photos: photos ?? [], visible, usage, onCellClick };
}

/** Rating, label and hero keys mark the selected photos; single keys stay free while typing (P5). */
export function usePhotoMarkKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const { selected, clearSelection } = useBrowserStore.getState();
      if (!selected.size) return;
      if (e.key === 'Escape') {
        clearSelection();
        return;
      }
      const mark = markForKey(e.key);
      if (!mark) return;
      e.preventDefault();
      useProjectStore.getState().update((p) => markPhotos(p, selected, mark));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
