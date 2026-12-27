/**
 * Messages between main, the export workers and the renderer (X1–X4). Everything is in pixels
 * of the output file: the plan (exportPlan.ts) has already turned mm into px.
 */
import type { Project } from './model';

/**
 * `pdf`: the lab's spreads (full size) in one PDF, a page per spread at its real size (X2).
 * `client-pdf`: a small PDF of the album for the couple to look through (X8).
 */
export type ExportFileType = 'jpg' | 'tiff' | 'pdf' | 'client-pdf';

export const isPdf = (type: ExportFileType): boolean => type === 'pdf' || type === 'client-pdf';
/** One file per spread, or the spread cut in the middle into a left and a right page. */
export type ExportSplit = 'spread' | 'page';

export interface ExportSettings {
  fileType: ExportFileType;
  split: ExportSplit;
}

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = { fileType: 'jpg', split: 'spread' };

export const JPEG_QUALITY = 95;
/** Client PDF (X8): small enough to send by email. */
export const CLIENT_PDF_DPI = 150;
export const CLIENT_PDF_QUALITY = 80;
/** The whole client PDF stays under this, so it can be sent by email (X8: below 50 MB). */
export const CLIENT_PDF_MAX_BYTES = 45 * 1024 * 1024;

/** One photo frame of a spread, ready for the worker. */
export interface FramePlan {
  /** Frame rectangle in output px; may reach past the canvas into nothing (it is cut there). */
  left: number;
  top: number;
  width: number;
  height: number;
  path: string;
  /** File name for messages. */
  name: string;
  /**
   * Part of the upright photo that is drawn, normalised 0–1. Unrotated it fills the frame; rotated
   * it is the rotated frame's bounding box, centred on the frame (architecture §8).
   */
  source: { x: number; y: number; w: number; h: number };
  /** Size of that part in output px. */
  coverWidth: number;
  coverHeight: number;
  /** Degrees, clockwise, as in the editor. */
  rotation: number;
  /** Black and white (E12). */
  bw: boolean;
  /** Border inside the frame's edge and outer corner radius (T5), output px; 0 for none. */
  border: number;
  borderColor: string;
  radius: number;
}

/** An output file: which columns of the spread it holds. */
export interface FilePlan {
  path: string;
  left: number;
  width: number;
}

export interface SpreadPlan {
  spreadId: string;
  /** 1-based position in the album. */
  number: number;
  width: number;
  height: number;
  dpi: number;
  background: string;
  /** Spreads for a PDF are written as JPEG and put together afterwards. */
  fileType: 'jpg' | 'tiff';
  quality: number;
  /** Largest JPEG allowed; quality is lowered step by step to stay under it (client PDF). */
  maxBytes?: number;
  /** Bottom to top. */
  frames: FramePlan[];
  files: FilePlan[];
  /** Carousel: number of slides, one file each. */
  slides?: number;
  /** Text drawn by the renderer: a transparent PNG of the whole spread (X1). */
  text?: Uint8Array;
}

/** A PDF made of JPEG spreads, one per page; page sizes in PostScript points. */
export interface PdfPlan {
  path: string;
  pages: { image: string; widthPt: number; heightPt: number }[];
  title: string;
}

export type ExportWorkerRequest =
  { type: 'export'; taskId: number; plan: SpreadPlan } | { type: 'pdf'; taskId: number; plan: PdfPlan };

export type ExportWorkerResponse =
  { type: 'done'; taskId: number; files: string[] } | { type: 'failed'; taskId: number; message: string };

/** What the renderer sends to start an export; main chooses the folder and loads the profile. */
export interface ExportRequest {
  project: Project;
  settings: ExportSettings;
  /** Text layers by spread id, for spreads that have text. */
  text: Record<string, Uint8Array>;
}

export type ExportEvent =
  | { type: 'started'; jobId: number; total: number; folder: string; slides?: number }
  | { type: 'spread-done'; jobId: number; spreadId: string; number: number; files: string[] }
  | { type: 'spread-failed'; jobId: number; spreadId: string; number: number; message: string }
  /** The export as a whole failed (e.g. the PDF could not be written). */
  | { type: 'failed'; jobId: number; message: string }
  | { type: 'finished'; jobId: number; done: number; failed: number };
