/**
 * Export plan (X1–X3): turns a spread in mm into the exact pixels of the lab's file. The canvas
 * size comes from the lab profile (`spreadPx`), never from a computation, so the file matches
 * what the lab expects to the pixel. Frames use the same placement as the editor
 * (`coverSize` + `visibleArea`), so the exported spread looks like the one on screen.
 */
import { getFormat, type LabProfile } from './lab';
import { coverSize, visibleArea } from './layout';
import { stackOrder } from './freeEdit';
import type { Mm, Project } from './model';
import type { ExportSettings, FilePlan, FramePlan, SpreadPlan } from './exportProtocol';

export interface ExportSize {
  width: number;
  height: number;
  dpi: number;
  widthMm: Mm;
  heightMm: Mm;
}

/** Pixel size of every spread of the project, from its lab profile. */
export function exportSize(profile: LabProfile, project: Project): ExportSize {
  const { productId, formatId } = project.lab;
  const format = getFormat(profile, productId, formatId);
  if (!format)
    throw new Error(`Format "${formatId}" of product "${productId}" not in profile "${profile.id}"`);
  const [width, height] = format.spreadPx;
  const [widthMm, heightMm] = format.spreadMm;
  return { width, height, dpi: profile.dpi, widthMm, heightMm };
}

// eslint-disable-next-line no-control-regex
const UNSAFE_IN_FILE_NAME = /[\\/:*?"<>|\u0000-\u001f]/g;

/** The project name made safe as a file name on macOS and Windows. */
export function fileStem(name: string): string {
  const stem = name
    .replace(UNSAFE_IN_FILE_NAME, '-')
    .trim()
    .replace(/[. ]+$/, '');
  return stem || 'album';
}

/** `{project}_{NN}.jpg` (architecture §10). */
export function exportFileName(
  stem: string,
  number: number,
  settings: Pick<ExportSettings, 'fileType'>,
): string {
  const ext = settings.fileType === 'tiff' ? 'tif' : 'jpg';
  return `${stem}_${String(number).padStart(2, '0')}.${ext}`;
}

const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? path;

/** Plan of one spread; `join` builds a path in the output folder (node:path in main). */
export function planSpread(
  project: Project,
  index: number,
  size: ExportSize,
  settings: ExportSettings,
  folder: string,
  join: (folder: string, name: string) => string,
): SpreadPlan {
  const spread = project.spreads[index];
  if (!spread) throw new Error(`No spread ${index + 1}`);
  const sx = size.width / size.widthMm;
  const sy = size.height / size.heightMm;
  const photos = new Map(project.photos.map((p) => [p.id, p]));

  const frames: FramePlan[] = [];
  for (const frame of stackOrder(spread.frames)) {
    const photo = frame.photoId ? photos.get(frame.photoId) : undefined;
    if (!photo) continue;
    const { rect, crop } = frame;
    const left = Math.round(rect.x * sx);
    const top = Math.round(rect.y * sy);
    const width = Math.round((rect.x + rect.w) * sx) - left;
    const height = Math.round((rect.y + rect.h) * sy) - top;
    if (width <= 0 || height <= 0) continue;
    const rotation = crop.rotation % 360 === 0 ? 0 : crop.rotation;
    const cover = coverSize(rect, rotation);
    frames.push({
      left,
      top,
      width,
      height,
      path: photo.path,
      name: fileName(photo.path),
      source: visibleArea(photo, cover.w / cover.h, crop),
      coverWidth: rotation ? Math.max(1, Math.round(cover.w * sx)) : width,
      coverHeight: rotation ? Math.max(1, Math.round(cover.h * sy)) : height,
      rotation,
    });
  }

  const stem = fileStem(project.name);
  const number = index + 1;
  const file = (n: number, left: number, width: number): FilePlan => ({
    path: join(folder, exportFileName(stem, n, settings)),
    left,
    width,
  });
  const half = Math.round(size.width / 2);
  const files =
    settings.split === 'page'
      ? [file(2 * number - 1, 0, half), file(2 * number, half, size.width - half)]
      : [file(number, 0, size.width)];

  return {
    spreadId: spread.id,
    number,
    width: size.width,
    height: size.height,
    dpi: size.dpi,
    background: spread.background ?? project.settings.background,
    fileType: settings.fileType,
    frames,
    files,
  };
}
