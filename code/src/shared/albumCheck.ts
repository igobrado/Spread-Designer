/** Checks over the whole album, shown in the spread strip and in Review before export. */
import { coverSize, effectiveDpi, LOW_DPI } from './layout';
import type { Frame, Photo, Spread } from './model';

/** Resolution the photo prints at in its frame, with the frame's zoom and rotation. */
export function frameDpi(frame: Frame, photo: Photo): number {
  return Math.round(effectiveDpi(photo, coverSize(frame.rect, frame.crop.rotation), frame.crop.zoom));
}

export interface LowDpiFrame {
  spreadIndex: number;
  frameId: string;
  photoId: string;
  dpi: number;
}

/** Every frame whose photo prints under `LOW_DPI`, in album order. */
export function lowDpiFrames(project: {
  spreads: readonly Spread[];
  photos: readonly Photo[];
}): LowDpiFrame[] {
  const photos = new Map(project.photos.map((p) => [p.id, p]));
  return project.spreads.flatMap((spread, spreadIndex) =>
    spread.frames.flatMap((frame) => {
      const photo = frame.photoId ? photos.get(frame.photoId) : undefined;
      if (!photo) return [];
      const dpi = frameDpi(frame, photo);
      return dpi < LOW_DPI ? [{ spreadIndex, frameId: frame.id, photoId: photo.id, dpi }] : [];
    }),
  );
}
