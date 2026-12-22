/** Generates small test photos (never real client photos). Shared by Vitest and Playwright. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

export interface FakePhoto {
  width?: number;
  height?: number;
  /** EXIF DateTimeOriginal, "YYYY:MM:DD HH:MM:SS". */
  takenAt?: string;
  make?: string;
  model?: string;
  /** EXIF orientation 1–8. */
  orientation?: number;
  format?: 'jpeg' | 'png' | 'tiff';
  color?: string;
}

export async function makePhoto(path: string, opts: FakePhoto = {}): Promise<string> {
  mkdirSync(dirname(path), { recursive: true });
  let image = sharp({
    create: {
      width: opts.width ?? 120,
      height: opts.height ?? 80,
      channels: 3,
      background: opts.color ?? '#8a6',
    },
  });
  const format = opts.format ?? 'jpeg';
  if (format === 'jpeg') {
    image = image.withExif({
      IFD0: {
        ...(opts.make ? { Make: opts.make } : {}),
        ...(opts.model ? { Model: opts.model } : {}),
      },
      IFD2: opts.takenAt ? { DateTimeOriginal: opts.takenAt } : {},
    });
    if (opts.orientation) image = image.withMetadata({ orientation: opts.orientation });
    await image.jpeg({ quality: 70 }).toFile(path);
  } else if (format === 'png') {
    await image.png().toFile(path);
  } else {
    await image.tiff().toFile(path);
  }
  return path;
}

export function makeCorrupt(path: string): string {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from('this is not really a jpeg file'));
  return path;
}

/** `count` JPEGs named 0000.jpg… with increasing capture times, one minute apart. */
export async function makePhotoFolder(dir: string, count: number): Promise<string[]> {
  const paths: string[] = [];
  const base = Date.UTC(2026, 5, 20, 14, 0, 0);
  const batch = 50;
  for (let i = 0; i < count; i += batch) {
    const jobs: Promise<string>[] = [];
    for (let j = i; j < Math.min(count, i + batch); j++) {
      const d = new Date(base + j * 60_000);
      const p = (n: number): string => String(n).padStart(2, '0');
      const takenAt = `${d.getUTCFullYear()}:${p(d.getUTCMonth() + 1)}:${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:00`;
      jobs.push(
        makePhoto(join(dir, `${String(j).padStart(4, '0')}.jpg`), { takenAt, width: 96, height: 64 }),
      );
    }
    paths.push(...(await Promise.all(jobs)));
  }
  return paths;
}

/**
 * A photo with soft, random detail: it compresses about like a real photo, so file sizes of
 * exports are realistic (a flat colour would make any size limit meaningless).
 */
export async function makeTexturedPhoto(
  path: string,
  opts: { width: number; height: number; takenAt?: string },
): Promise<string> {
  mkdirSync(dirname(path), { recursive: true });
  const small = await sharp({
    create: {
      width: Math.round(opts.width / 8),
      height: Math.round(opts.height / 8),
      channels: 3,
      background: '#808080',
      noise: { type: 'gaussian', mean: 128, sigma: 50 },
    },
  })
    .png()
    .toBuffer();
  await sharp(small)
    .resize(opts.width, opts.height, { kernel: 'cubic' })
    .withExif({ IFD2: opts.takenAt ? { DateTimeOriginal: opts.takenAt } : {} })
    .jpeg({ quality: 85 })
    .toFile(path);
  return path;
}
