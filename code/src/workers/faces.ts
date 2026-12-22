/** Faces of a cached photo (A5): read from the cache, or detected on the preview and cached. */
import { existsSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import type { FaceBox } from '@shared/model';
import { cachePaths } from './cachePaths';
import { loadFaceDetector, type FaceDetector } from './faceDetection';

const detectors = new Map<string, Promise<FaceDetector | undefined>>();

/** Faces for `hash`, or 'unavailable' when there is no usable model. */
export async function facesFor(
  cacheDir: string,
  hash: string,
  modelPath: string,
): Promise<FaceBox[] | 'unavailable'> {
  const paths = cachePaths(cacheDir, hash);
  if (existsSync(paths.faces)) {
    try {
      return JSON.parse(await readFile(paths.faces, 'utf-8')) as FaceBox[];
    } catch {
      // A damaged cache file is detected again below.
    }
  }
  let detector = detectors.get(modelPath);
  if (!detector) {
    detector = loadFaceDetector(modelPath);
    detectors.set(modelPath, detector);
  }
  const loaded = await detector;
  if (!loaded) return 'unavailable';
  const faces = await loaded.detect(paths.preview);
  const tmp = `${paths.faces}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(faces));
  await rename(tmp, paths.faces);
  return faces;
}
