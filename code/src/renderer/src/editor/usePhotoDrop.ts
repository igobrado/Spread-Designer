import { useState, type DragEvent } from 'react';
import { PHOTO_DRAG_TYPE, SPREAD_DRAG_TYPE } from './gestures';

/** Makes an element a place to drop a photo on; `onPhoto` also gets the spread it was dragged off. */
export function usePhotoDrop(onPhoto: (photoId: string, fromSpreadId: string | undefined) => void) {
  const [over, setOver] = useState(false);
  return {
    'data-drop-target': over || undefined,
    onDragOver: (e: DragEvent): void => {
      if (!e.dataTransfer.types.includes(PHOTO_DRAG_TYPE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = e.dataTransfer.types.includes(SPREAD_DRAG_TYPE) ? 'move' : 'copy';
      setOver(true);
    },
    onDragLeave: (e: DragEvent): void => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (e: DragEvent): void => {
      setOver(false);
      const photoId = e.dataTransfer.getData(PHOTO_DRAG_TYPE);
      if (!photoId) return;
      e.preventDefault();
      onPhoto(photoId, e.dataTransfer.getData(SPREAD_DRAG_TYPE) || undefined);
    },
  };
}
