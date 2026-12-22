import sharp from 'sharp';
import { CACHE_KEY_PATTERN } from '@shared/importProtocol';
import { toHex } from '@shared/text';
import { cachePaths } from '../workers/cachePaths';

/**
 * Colour of one pixel of a photo's cached preview (the image the editor shows), for the
 * eyedropper (T2). `x` and `y` are 0–1 across the preview. Only reads the cache.
 */
export async function samplePixel(
  cacheDir: string,
  hash: unknown,
  x: unknown,
  y: unknown,
): Promise<string | null> {
  if (typeof hash !== 'string' || !CACHE_KEY_PATTERN.test(hash)) return null;
  if (typeof x !== 'number' || typeof y !== 'number' || !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
  try {
    const image = sharp(cachePaths(cacheDir, hash).preview);
    const { width = 0, height = 0 } = await image.metadata();
    if (!width || !height) return null;
    const left = Math.min(width - 1, Math.floor(x * width));
    const top = Math.min(height - 1, Math.floor(y * height));
    const { data } = await image
      .extract({ left, top, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return toHex(data[0] ?? 0, data[1] ?? 0, data[2] ?? 0);
  } catch {
    return null;
  }
}
