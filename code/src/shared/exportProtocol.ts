/**
 * Messages between main, the export workers and the renderer (X1–X4). Everything is in pixels
 * of the output file: the plan (exportPlan.ts) has already turned mm into px.
 */
import type { Project } from './model';

export type ExportFileType = 'jpg' | 'tiff';
/** One file per spread, or the spread cut in the middle into a left and a right page. */
export type ExportSplit = 'spread' | 'page';

export interface ExportSettings {
  fileType: ExportFileType;
  split: ExportSplit;
}

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = { fileType: 'jpg', split: 'spread' };

export const JPEG_QUALITY = 95;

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
  fileType: ExportFileType;
  /** Bottom to top. */
  frames: FramePlan[];
  files: FilePlan[];
  /** Text drawn by the renderer: a transparent PNG of the whole spread (X1). */
  text?: Uint8Array;
}

export type ExportWorkerRequest = { type: 'export'; taskId: number; plan: SpreadPlan };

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
  | { type: 'started'; jobId: number; total: number; folder: string }
  | { type: 'spread-done'; jobId: number; spreadId: string; number: number; files: string[] }
  | { type: 'spread-failed'; jobId: number; spreadId: string; number: number; message: string }
  | { type: 'finished'; jobId: number; done: number; failed: number };
