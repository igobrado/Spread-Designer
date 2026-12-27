/**
 * Export plan (X1–X3): turns a spread in mm into the exact pixels of the lab's file. The canvas
 * size comes from the lab profile (`spreadPx`), never from a computation, so the file matches
 * what the lab expects to the pixel. Frames use the same placement as the editor
 * (`coverSize` + `visibleArea`), so the exported spread looks like the one on screen.
 */
import { chosenFormat, type LabProfile } from './lab';
import { coverSize, visibleArea } from './layout';
import { drawnLook } from './frameLook';
import { stackOrder } from './freeEdit';
import type { Mm, Project } from './model';
import {
  CLIENT_PDF_DPI,
  CLIENT_PDF_MAX_BYTES,
  CLIENT_PDF_QUALITY,
  isPdf,
  JPEG_QUALITY,
  type ExportSettings,
  type FilePlan,
  type FramePlan,
  type PdfPlan,
  type SpreadPlan,
} from './exportProtocol';

const MM_PER_INCH = 25.4;
const PT_PER_INCH = 72;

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
  const format = chosenFormat(profile, project.lab);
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

/**
 * Pixel size the spreads are rendered at: the lab's size, or 150 DPI for the client PDF (X8),
 * where the lab's exact pixels do not matter.
 */
export function outputSize(size: ExportSize, settings: Pick<ExportSettings, 'fileType'>): ExportSize {
  if (settings.fileType !== 'client-pdf') return size;
  const px = (mm: Mm): number => Math.round((mm / MM_PER_INCH) * CLIENT_PDF_DPI);
  return { ...size, width: px(size.widthMm), height: px(size.heightMm), dpi: CLIENT_PDF_DPI };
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

/**
 * Plan of one spread; `join` builds a path in the output folder (node:path in main). For a PDF
 * the folder is a temporary one and the spread is one JPEG, put into the PDF afterwards.
 */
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
    const look = drawnLook(frame);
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
      bw: look.bw,
      border: look.borderMm * sx,
      borderColor: look.borderColor,
      radius: look.radiusMm * sx,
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
  const slides = isPdf(settings.fileType) ? undefined : project.lab.slides;
  const files = slides
    ? Array.from({ length: slides }, (_, i) => file(i + 1, (i * size.width) / slides, size.width / slides))
    : settings.split === 'page' && !isPdf(settings.fileType)
      ? [file(2 * number - 1, 0, half), file(2 * number, half, size.width - half)]
      : [file(number, 0, size.width)];

  return {
    spreadId: spread.id,
    number,
    width: size.width,
    height: size.height,
    dpi: size.dpi,
    background: spread.background ?? project.settings.background,
    fileType: settings.fileType === 'tiff' ? 'tiff' : 'jpg',
    quality: settings.fileType === 'client-pdf' ? CLIENT_PDF_QUALITY : JPEG_QUALITY,
    ...(settings.fileType === 'client-pdf'
      ? { maxBytes: Math.floor(CLIENT_PDF_MAX_BYTES / project.spreads.length) }
      : {}),
    frames,
    files,
    ...(slides ? { slides } : {}),
  };
}

/** `{project}.pdf` for the lab, `{project}_preview.pdf` for the client. */
export function pdfFileName(stem: string, settings: Pick<ExportSettings, 'fileType'>): string {
  return settings.fileType === 'client-pdf' ? `${stem}_preview.pdf` : `${stem}.pdf`;
}

/** The PDF of the spreads' JPEGs, one spread per page at its real size in mm (X2, X8). */
export function planPdf(
  project: Project,
  size: ExportSize,
  settings: Pick<ExportSettings, 'fileType'>,
  folder: string,
  images: readonly string[],
  join: (folder: string, name: string) => string,
): PdfPlan {
  const pt = (mm: Mm): number => (mm / MM_PER_INCH) * PT_PER_INCH;
  return {
    path: join(folder, pdfFileName(fileStem(project.name), settings)),
    title: project.name,
    pages: images.map((image) => ({ image, widthPt: pt(size.widthMm), heightPt: pt(size.heightMm) })),
  };
}
