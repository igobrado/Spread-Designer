import { photoPlacement } from '@shared/layout';
import type { Frame, Photo } from '@shared/model';
import { setProjectBackground, setSpreadBackground, updateTextBox } from '@shared/text';
import { useProjectStore } from '../project/store';
import { useEditorStore } from './editorStore';

/**
 * Where a point of the spread (mm) falls on the photo in `frame`, as 0–1 across the photo: the
 * inverse of how FrameView draws it (centre, zoom and rotation).
 */
export function photoPointAt(
  photo: Photo,
  frame: Frame,
  at: { x: number; y: number },
): { x: number; y: number } {
  const place = photoPlacement(photo, frame.rect, frame.crop);
  const dx = at.x - (frame.rect.x + frame.rect.w / 2);
  const dy = at.y - (frame.rect.y + frame.rect.h / 2);
  const a = (-frame.crop.rotation * Math.PI) / 180;
  const ix = dx * Math.cos(a) - dy * Math.sin(a);
  const iy = dx * Math.sin(a) + dy * Math.cos(a);
  const clamp = (v: number): number => Math.min(1, Math.max(0, v));
  return { x: clamp((place.originX + ix) / place.width), y: clamp((place.originY + iy) / place.height) };
}

/** Eyedropper (T2): reads the preview pixel under the pointer and applies it to `target`. */
export async function pickColourAt(
  photo: Photo,
  frame: Frame,
  at: { x: number; y: number },
  target: 'spread' | 'project' | 'text',
): Promise<void> {
  const point = photoPointAt(photo, frame, at);
  const colour = await window.api.photos.samplePixel(photo.quickHash, point.x, point.y);
  if (!colour) return;
  const { project, update } = useProjectStore.getState();
  const { spreadIndex, selectedTextId } = useEditorStore.getState();
  const spread = project?.spreads[spreadIndex];
  if (!spread) return;
  if (target === 'project') update((p) => setProjectBackground(p, colour));
  else if (target === 'spread') update((p) => setSpreadBackground(p, spread.id, colour));
  else if (selectedTextId) update((p) => updateTextBox(p, spread.id, selectedTextId, { color: colour }));
}
