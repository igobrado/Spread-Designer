import { join } from 'node:path';

/** Where the thumbnail, preview and detected faces of a photo live in the cache, by quick hash. */
export function cachePaths(
  cacheDir: string,
  hash: string,
): { dir: string; thumb: string; preview: string; faces: string } {
  const dir = join(cacheDir, hash.slice(0, 2), hash);
  return {
    dir,
    thumb: join(dir, 'thumb.jpg'),
    preview: join(dir, 'preview.jpg'),
    faces: join(dir, 'faces.json'),
  };
}
