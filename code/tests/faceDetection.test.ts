import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FACE_MODEL_FILE,
  hasSkinColour,
  loadFaceDetector,
  nonMaxSuppression,
  type FaceDetector,
} from '../src/workers/faceDetection';
import { makePhoto } from './fixtures/images';
import { tempDir } from './helpers';

const modelPath = resolve(__dirname, '../resources/models', FACE_MODEL_FILE);
const fixtures = resolve(__dirname, 'fixtures/faces');
const crews = ['01', '08', '11', '12', '13', '14', '15', '16', '17'].map((n) => `apollo-${n}.jpg`);

let detector: FaceDetector | undefined;
async function getDetector(): Promise<FaceDetector> {
  detector ??= await loadFaceDetector(modelPath);
  if (!detector) throw new Error('model did not load');
  return detector;
}

afterEach(() => vi.restoreAllMocks());

describe('face detection (A5)', () => {
  it('finds at least 90 % of the faces, never more than are there', async () => {
    const d = await getDetector();
    let found = 0;
    for (const name of crews) {
      const faces = await d.detect(join(fixtures, name));
      expect(faces.length, name).toBeLessThanOrEqual(3);
      for (const f of faces) {
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.x + f.w).toBeLessThanOrEqual(1);
        expect(f.y + f.h).toBeLessThanOrEqual(1);
      }
      found += faces.length;
    }
    expect(found / (crews.length * 3)).toBeGreaterThanOrEqual(0.9);
  });

  it('finds no faces in photos without people', async () => {
    const d = await getDetector();
    const dir = tempDir();
    const generated = [
      await makePhoto(join(dir, 'plain.jpg'), { width: 1200, height: 800, color: '#d9a07a' }),
      await makePhoto(join(dir, 'portrait.jpg'), { width: 800, height: 1200, color: '#334455' }),
    ];
    for (const path of [join(fixtures, 'earth.jpg'), join(fixtures, 'launch.jpg'), ...generated]) {
      expect(await d.detect(path), path).toEqual([]);
    }
  });

  it('returns faces relative to the oriented photo', async () => {
    const d = await getDetector();
    const faces = await d.detect(join(fixtures, 'apollo-11.jpg'));
    // Collins stands in the middle, higher than the other two.
    const middle = faces[1]!;
    expect(middle.x + middle.w / 2).toBeCloseTo(0.48, 1);
    expect(middle.y).toBeLessThan(faces[0]!.y);
  });

  it('works without the model: no detector and a warning in the log', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await loadFaceDetector(join(tempDir(), 'missing.onnx'))).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Face model not found'));
  });

  it('keeps the best of overlapping boxes', () => {
    const kept = nonMaxSuppression([
      { x1: 0, y1: 0, x2: 1, y2: 1, score: 0.8 },
      { x1: 0.05, y1: 0, x2: 1.05, y2: 1, score: 0.9 },
      { x1: 2, y1: 2, x2: 3, y2: 3, score: 0.75 },
    ]);
    expect(kept.map((k) => k.score)).toEqual([0.9, 0.75]);
  });

  it('judges skin colour, and lets black-and-white regions pass', () => {
    const fill = (r: number, g: number, b: number): Uint8Array => {
      const buf = new Uint8Array(4 * 4 * 3);
      for (let i = 0; i < 16; i++) buf.set([r, g, b], i * 3);
      return buf;
    };
    const box = { x1: 0, y1: 0, x2: 4, y2: 4 };
    expect(hasSkinColour(fill(224, 172, 140), 4, box)).toBe(true);
    expect(hasSkinColour(fill(40, 90, 200), 4, box)).toBe(false);
    expect(hasSkinColour(fill(128, 128, 128), 4, box)).toBe(true);
  });
});
