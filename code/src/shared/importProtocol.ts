/** Messages between main and the import worker (utilityProcess), and import events sent to the renderer. */
import type { FaceBox, Photo } from './model';

export const IMPORT_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.tif', '.tiff'] as const;

/** Paths of files and folders, or what to ask the user for. */
export type ImportSource = string[] | 'files' | 'folders';

export const THUMB_SIZE_PX = 320;
export const PREVIEW_SIZE_PX = 2560;

/** Face detection model in resources/models (UltraFace RFB-640, MIT). */
export const FACE_MODEL_FILE = 'ultraface-rfb-640.onnx';

/** Photo data the worker can determine; the renderer adds id and user fields. */
export type ImportedPhoto = Omit<Photo, 'id' | 'rating' | 'color' | 'hero'>;

export type WorkerRequest =
  | { type: 'process'; taskId: number; path: string; cacheDir: string }
  /** Face detection on the cached preview of `hash` (A5); runs after all thumbnails. */
  | { type: 'faces'; taskId: number; hash: string; cacheDir: string; modelPath: string };

export type WorkerResponse =
  | { type: 'done'; taskId: number; photo: ImportedPhoto; cached: boolean }
  | { type: 'failed'; taskId: number; path: string; message: string }
  | { type: 'faces'; taskId: number; hash: string; faces: FaceBox[] }
  /** The face model is missing or does not load: faces stay empty for the whole session. */
  | { type: 'faces-unavailable'; taskId: number };

/** Faces found for the photos with this quick hash. */
export interface FacesEvent {
  hash: string;
  faces: FaceBox[];
}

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
