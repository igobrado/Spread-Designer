import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { join } from 'node:path';
import {
  carouselProfile,
  hasItemsPast,
  isSlideEmpty,
  labProfiles,
  setSlides,
  slideAt,
  slideRects,
} from '@shared/carousel';
import { exportSize, planSpread } from '@shared/exportPlan';
import { addFreeFrame, snapLines } from '@shared/freeEdit';
import { guidesFor } from '@shared/guides';
import { chosenSizeMm } from '@shared/lab';
import type { Photo, Project } from '@shared/model';
import { createProject } from '@shared/project';
import { renderSpread } from '../src/workers/exportSpread';
import { makePhoto } from './fixtures/images';
import { fraveroProfile, instagramProfile, tempDir } from './helpers';

const profile = instagramProfile();
const W = 91.44;

function carousel(slides = 3, photos: Photo[] = []): Project {
  const p = createProject({ name: 'Story', profile, productId: 'carousel', formatId: '4x5', slides }, 'id');
  return { ...p, photos };
}
const canvasOf = (p: Project): { w: number; h: number } => {
  const s = chosenSizeMm(profile, p.lab);
  return { w: s.width, h: s.height };
};
const photo = (path: string): Photo => ({
  id: 'p1',
  path,
  size: 1,
  mtime: 0,
  quickHash: '0'.repeat(40),
  widthPx: 3000,
  heightPx: 2000,
  faces: [],
});
/** A photo that fills slides `from` to `to` (0-based, inclusive). */
function withPhoto(p: Project, from: number, to: number): Project {
  const { h } = canvasOf(p);
  const fill = { x: from * W, y: 0, w: (to - from + 1) * W, h };
  return addFreeFrame(p, p.spreads[0]!.id, 'p1', { x: 0, y: 0 }, fill, () => 'f1', fill);
}

describe('Instagram carousel', () => {
  it('starts as one free spread of slides, with no blank halves', () => {
    const p = carousel();
    expect(p.spreads).toMatchObject([{ mode: 'free', frames: [], texts: [] }]);
    expect(p.settings).toMatchObject({ firstSpreadFull: true, lastSpreadFull: true, gutterZoneMm: 0 });
    expect(canvasOf(p).w).toBeCloseTo(3 * W);
  });

  it('is exactly 1080 px per slide for every number of slides', () => {
    for (let n = 2; n <= 20; n++)
      expect(exportSize(profile, carousel(n))).toMatchObject({ width: 1080 * n, height: 1350 });
  });

  it('keeps its profile apart from the labs', () => {
    const all = [fraveroProfile(), profile];
    expect(labProfiles(all).map((p) => p.id)).toEqual(['fravero-prophoto']);
    expect(carouselProfile(all)?.id).toBe('instagram');
  });

  it('has a safe zone on each slide and snaps to the cuts', () => {
    const p = carousel();
    const canvas = canvasOf(p);
    const guides = guidesFor(canvas, p.settings, undefined, 3);
    expect(guides.slides?.map((s) => s.rect.x)).toEqual([0, expect.closeTo(W), expect.closeTo(2 * W)]);
    expect(guides.slides?.[1]?.safe).toMatchObject({ x: expect.closeTo(W + 5), w: expect.closeTo(W - 10) });
    const { x } = snapLines(p.spreads[0]!, '', guides);
    expect(x.some((v) => Math.abs(v - 2 * W) < 0.001)).toBe(true);
  });

  it('finds the slide under a point and whether it is empty', () => {
    const p = withPhoto(carousel(3, [photo('a.jpg')]), 0, 1);
    const canvas = canvasOf(p);
    expect([-5, 10, W + 1, 999].map((x) => slideAt(canvas, 3, x))).toEqual([0, 0, 1, 2]);
    expect(slideRects(canvas, 3).map((s) => isSlideEmpty(p.spreads[0]!, s))).toEqual([false, false, true]);
  });

  it('adds and removes slides without moving anything', () => {
    const p = withPhoto(carousel(3, [photo('a.jpg')]), 2, 2);
    expect(setSlides(p, 4).lab.slides).toBe(4);
    expect(setSlides(p, 4).spreads).toBe(p.spreads);
    expect(hasItemsPast(p, 2 * W)).toBe(true);
    expect(hasItemsPast(p, 3 * W)).toBe(false);
  });

  it('exports one file per slide; a photo across two of them continues at the cut', async () => {
    const dir = tempDir();
    const path = join(dir, 'a.jpg');
    await makePhoto(path, { width: 3000, height: 2000, color: '#cc2020' });
    const p = withPhoto(carousel(3, [photo(path)]), 0, 1);
    const plan = planSpread(p, 0, exportSize(profile, p), { fileType: 'jpg', split: 'spread' }, dir, join);
    expect(plan.files.map((f) => [f.left, f.width])).toEqual([
      [0, 1080],
      [1080, 1080],
      [2160, 1080],
    ]);
    await renderSpread(plan);
    for (const [i, white] of [false, false, true].entries()) {
      const file = join(dir, `Story_0${i + 1}.jpg`);
      const meta = await sharp(file).metadata();
      expect([meta.width, meta.height, meta.format]).toEqual([1080, 1350, 'jpeg']);
      // Both edges of the slide: no gap at the cut.
      const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
      const mid = 675 * info.width * info.channels;
      for (const x of [0, 1079]) {
        const green = data[mid + x * info.channels + 1]!;
        if (white) expect(green).toBeGreaterThan(250);
        else expect(green).toBeLessThan(80);
      }
    }
  });
});
