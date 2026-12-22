/**
 * Reads one photo and makes its thumbnail and preview (P2). Runs inside the import worker; kept
 * free of Electron so it can be unit-tested directly.
 */
import { createHash } from 'node:crypto';
import { mkdir, open, rename, stat } from 'node:fs/promises';
import exifr from 'exifr';
import sharp, { type Sharp } from 'sharp';
import { cachePaths } from './cachePaths';
import { PREVIEW_SIZE_PX, THUMB_SIZE_PX, type ImportedPhoto } from '@shared/importProtocol';

// Each worker handles one photo at a time; parallelism comes from running several workers.
sharp.concurrency(1);
sharp.cache(false);

const EDGE_BYTES = 64 * 1024;

/**
 * Identity of a file that survives moving or renaming it: size, modification time and a hash
 * of the first and last 64 KB.
 */
export async function quickHash(path: string): Promise<{ hash: string; size: number; mtime: number }> {
  const info = await stat(path);
  const handle = await open(path, 'r');
  try {
    const head = Buffer.alloc(Math.min(EDGE_BYTES, info.size));
    await handle.read(head, 0, head.length, 0);
    const tailLength = Math.min(EDGE_BYTES, Math.max(0, info.size - head.length));
    const tail = Buffer.alloc(tailLength);
    if (tailLength > 0) await handle.read(tail, 0, tailLength, info.size - tailLength);
    const hash = createHash('sha1')
      .update(`${info.size}:${Math.round(info.mtimeMs)}:`)
      .update(head)
      .update(tail)
      .digest('hex');
    return { hash, size: info.size, mtime: Math.round(info.mtimeMs) };
  } finally {
    await handle.close();
  }
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

interface ExifData {
  DateTimeOriginal?: Date;
  CreateDate?: Date;
  Make?: string;
  Model?: string;
  BodySerialNumber?: string;
}

async function readExif(path: string): Promise<ExifData> {
  try {
    return ((await exifr.parse(path, {
      pick: ['DateTimeOriginal', 'CreateDate', 'Make', 'Model', 'BodySerialNumber'],
    })) ?? {}) as ExifData;
  } catch {
    return {};
  }
}

/** Writes via a temp file so a crash never leaves a half-written image in the cache. */
async function writeJpeg(pipeline: Sharp, size: number, quality: number, target: string): Promise<void> {
  const tmp = `${target}.${process.pid}.tmp`;
  await pipeline
    .clone()
    .resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality, mozjpeg: true })
    .toFile(tmp);
  await rename(tmp, target);
}

function isoLocal(date: Date | undefined): string | undefined {
  // exifr returns EXIF local time as a Date in the process time zone; keep it as wall-clock time.
  if (!date || Number.isNaN(date.getTime())) return undefined;
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

export async function processImage(
  path: string,
  cacheDir: string,
): Promise<{ photo: ImportedPhoto; cached: boolean }> {
  const { hash, size, mtime } = await quickHash(path);
  const cache = cachePaths(cacheDir, hash);

  // `.rotate()` applies the EXIF orientation, so the cache and the reported size are upright.
  const image = sharp(path, { failOn: 'error' }).rotate();
  const [meta, exif] = await Promise.all([image.metadata(), readExif(path)]);
  const { width: widthPx, height: heightPx } = meta.autoOrient;
  if (!widthPx || !heightPx) throw new Error('Image has no dimensions');

  const cached = (await exists(cache.thumb)) && (await exists(cache.preview));
  if (!cached) {
    await mkdir(cache.dir, { recursive: true });
    await writeJpeg(image, THUMB_SIZE_PX, 80, cache.thumb);
    await writeJpeg(image, PREVIEW_SIZE_PX, 85, cache.preview);
  }

  const camera = [exif.Make, exif.Model, exif.BodySerialNumber].filter(Boolean).join(' ').trim();
  const takenAt = isoLocal(exif.DateTimeOriginal ?? exif.CreateDate);
  return {
    cached,
    photo: {
      path,
      size,
      mtime,
      quickHash: hash,
      widthPx,
      heightPx,
      ...(takenAt ? { takenAt } : {}),
      ...(camera ? { camera } : {}),
      faces: [],
    },
  };
}
