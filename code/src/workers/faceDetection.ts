/**
 * Face detection for smart crops (A5), run in the import worker on the cached preview.
 * Model: UltraFace RFB-640 (MIT, resources/models/ultraface-LICENSE.txt). Input 640×480 RGB,
 * output per anchor: [background, face] scores and a normalised corner box. Kept free of
 * Electron so it can be unit-tested directly.
 */
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import type { FaceBox } from '@shared/model';

export { FACE_MODEL_FILE } from '@shared/importProtocol';

const INPUT_W = 640;
const INPUT_H = 480;
/** Face probability needed to keep a box. */
const SCORE_THRESHOLD = 0.7;
/** Boxes overlapping more than this (intersection over union) are the same face. */
const NMS_IOU = 0.3;
/** Smaller boxes (share of the shorter image side) are noise, not faces worth cropping around. */
const MIN_FACE = 0.015;
/**
 * Share of a box that must be skin coloured. Round shapes (the Earth, buttons on a suit, a lamp)
 * can look like a face to the model at low resolution, but they are not skin.
 */
const MIN_SKIN_SHARE = 0.15;

export interface FaceDetector {
  /** Faces in an image file, normalised 0–1 to the image as stored (already oriented). */
  detect(path: string): Promise<FaceBox[]>;
}

interface Candidate {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  score: number;
}

function iou(a: Candidate, b: Candidate): number {
  const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
  const h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  return inter / ((a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter);
}

/** Keeps the best box of every group of overlapping boxes. */
export function nonMaxSuppression(candidates: Candidate[], threshold = NMS_IOU): Candidate[] {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const kept: Candidate[] = [];
  for (const c of sorted) if (kept.every((k) => iou(k, c) <= threshold)) kept.push(c);
  return kept;
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Whether a region of an RGB buffer could be a face by colour: enough pixels in the usual skin
 * range (YCbCr), or no colour at all (black-and-white photos cannot be judged and pass).
 */
export function hasSkinColour(
  rgb: Uint8Array | Buffer,
  stride: number,
  box: { x1: number; y1: number; x2: number; y2: number },
): boolean {
  let skin = 0;
  let chroma = 0;
  let count = 0;
  for (let y = Math.floor(box.y1); y < Math.ceil(box.y2); y++) {
    for (let x = Math.floor(box.x1); x < Math.ceil(box.x2); x++) {
      const i = (y * stride + x) * 3;
      const r = rgb[i] ?? 0;
      const g = rgb[i + 1] ?? 0;
      const b = rgb[i + 2] ?? 0;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      chroma += Math.abs(cb - 128) + Math.abs(cr - 128);
      if (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173) skin++;
      count++;
    }
  }
  if (count === 0) return false;
  if (chroma / count < 6) return true;
  return skin / count >= MIN_SKIN_SHARE;
}

/**
 * Loads the model, or returns undefined (with a warning in the log) when it is missing or
 * cannot be loaded: the app then works without faces.
 */
export async function loadFaceDetector(modelPath: string): Promise<FaceDetector | undefined> {
  if (!existsSync(modelPath)) {
    console.warn(`Face model not found at ${modelPath}; photos are imported without faces.`);
    return undefined;
  }
  let session;
  let ort;
  try {
    // Loaded lazily with require (the worker bundle is CommonJS): a missing or broken native
    // binary then only disables faces instead of stopping the worker; require also reads asar.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ort = require('onnxruntime-node') as typeof import('onnxruntime-node');
    // One thread per worker: parallelism comes from running several import workers.
    session = await ort.InferenceSession.create(modelPath, { logSeverityLevel: 3, intraOpNumThreads: 1 });
  } catch (error) {
    console.warn(
      `Face model could not be loaded (${(error as Error).message}); photos are imported without faces.`,
    );
    return undefined;
  }
  const { Tensor } = ort;

  return {
    async detect(path) {
      // Letterbox into the model input so faces keep their shape in portrait and landscape photos.
      const meta = await sharp(path).metadata();
      const width = meta.autoOrient.width;
      const height = meta.autoOrient.height;
      const scale = Math.min(INPUT_W / width, INPUT_H / height);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      const left = Math.floor((INPUT_W - w) / 2);
      const top = Math.floor((INPUT_H - h) / 2);
      const { data } = await sharp(path)
        .rotate()
        .resize(w, h, { fit: 'fill' })
        .extend({
          left,
          top,
          right: INPUT_W - w - left,
          bottom: INPUT_H - h - top,
          background: { r: 127, g: 127, b: 127 },
        })
        .removeAlpha()
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });

      const plane = INPUT_W * INPUT_H;
      const input = new Float32Array(3 * plane);
      for (let i = 0; i < plane; i++) {
        input[i] = ((data[i * 3] ?? 0) - 127) / 128;
        input[plane + i] = ((data[i * 3 + 1] ?? 0) - 127) / 128;
        input[2 * plane + i] = ((data[i * 3 + 2] ?? 0) - 127) / 128;
      }
      const output = await session.run({ input: new Tensor('float32', input, [1, 3, INPUT_H, INPUT_W]) });
      const scores = output.scores?.data as Float32Array;
      const boxes = output.boxes?.data as Float32Array;

      const candidates: Candidate[] = [];
      for (let i = 0; i < scores.length / 2; i++) {
        const score = scores[i * 2 + 1] ?? 0;
        if (score < SCORE_THRESHOLD) continue;
        // Back from the letterboxed input to the photo.
        const x1 = clamp(((boxes[i * 4] ?? 0) * INPUT_W - left) / w);
        const y1 = clamp(((boxes[i * 4 + 1] ?? 0) * INPUT_H - top) / h);
        const x2 = clamp(((boxes[i * 4 + 2] ?? 0) * INPUT_W - left) / w);
        const y2 = clamp(((boxes[i * 4 + 3] ?? 0) * INPUT_H - top) / h);
        candidates.push({ x1, y1, x2, y2, score });
      }

      const shorter = Math.min(width, height);
      const inInput = (c: Candidate): Candidate => ({
        ...c,
        x1: left + c.x1 * w,
        x2: left + c.x2 * w,
        y1: top + c.y1 * h,
        y2: top + c.y2 * h,
      });
      return nonMaxSuppression(candidates)
        .filter(
          (c) => (c.x2 - c.x1) * width >= MIN_FACE * shorter && (c.y2 - c.y1) * height >= MIN_FACE * shorter,
        )
        .filter((c) => hasSkinColour(data, INPUT_W, inInput(c)))
        .sort((a, b) => a.x1 - b.x1)
        .map((c) => ({ x: c.x1, y: c.y1, w: c.x2 - c.x1, h: c.y2 - c.y1 }));
    },
  };
}
