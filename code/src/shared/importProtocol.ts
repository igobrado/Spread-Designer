/** Messages between main and the import worker (utilityProcess), and import events sent to the renderer. */
import type { Photo } from './model';

export const IMPORT_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.tif', '.tiff'] as const;

export const THUMB_SIZE_PX = 320;
export const PREVIEW_SIZE_PX = 2560;

/** Photo data the worker can determine; the renderer adds id and user fields. */
export type ImportedPhoto = Omit<Photo, 'id' | 'rating' | 'color' | 'hero'>;

export type WorkerRequest = { type: 'process'; taskId: number; path: string; cacheDir: string };

export type WorkerResponse =
  | { type: 'done'; taskId: number; photo: ImportedPhoto; cached: boolean }
  | { type: 'failed'; taskId: number; path: string; message: string };

export type ImportEvent =
  | { type: 'started'; jobId: number; total: number }
  | { type: 'photo'; jobId: number; photo: ImportedPhoto }
  | { type: 'failed'; jobId: number; path: string; message: string }
  | { type: 'finished'; jobId: number; imported: number; failed: number };

export function isImportable(path: string): boolean {
  const lower = path.toLowerCase();
  return IMPORT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** Cache keys are SHA-1 hex; anything else in an sdimg:// URL is rejected. */
export const CACHE_KEY_PATTERN = /^[0-9a-f]{40}$/;
