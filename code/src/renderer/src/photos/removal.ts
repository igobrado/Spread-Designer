/** Removing the selected photos from the project; their files are never touched. */
import { lockedPhotos, removePhotos } from '@shared/albumEdit';
import type { Photo } from '@shared/model';
import { filterPhotos, photoUsage } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { useEditorStore } from '../editor/editorStore';
import { useProjectStore } from '../project/store';
import { useBrowserStore } from './browserStore';

const t = strings.removePhotos;

/** Selected photos the filters show: one that cannot be seen is not removed by surprise. */
export function selectedPhotos(): Photo[] {
  const { project } = useProjectStore.getState();
  const { filter, selected } = useBrowserStore.getState();
  if (!project || selected.size === 0) return [];
  return filterPhotos(project.photos, filter, photoUsage(project)).filter((p) => selected.has(p.id));
}

/** Numbers of the spreads that hold any of these photos. */
export function spreadsWith(ids: ReadonlySet<string>): number[] {
  const spreads = useProjectStore.getState().project?.spreads ?? [];
  return spreads.flatMap((s, i) =>
    s.frames.some((f) => f.photoId !== undefined && ids.has(f.photoId)) ? [i + 1] : [],
  );
}

/** Removes photos from the project and its spreads, as one undo step, and says what happened. */
export function removeFromProject(ids: ReadonlySet<string>, canvas: { w: number; h: number }): void {
  const { project, update } = useProjectStore.getState();
  if (!project) return;
  const locked = lockedPhotos(project, ids).size;
  const removed = ids.size - locked;
  update((p) => removePhotos(p, ids, canvas));

  const editor = useEditorStore.getState();
  const open = useProjectStore.getState().project?.spreads[editor.spreadIndex];
  if (editor.selectedFrameId && !open?.frames.some((f) => f.id === editor.selectedFrameId))
    editor.selectFrame(undefined);
  if (removed > 0) useBrowserStore.getState().clearSelection();
  editor.showNotice(
    [...(removed > 0 ? [t.done(removed)] : []), ...(locked > 0 ? [t.locked(locked)] : [])].join(' '),
  );
}
