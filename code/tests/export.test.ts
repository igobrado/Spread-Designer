import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { exportFileName, exportSize, fileStem, outputSize, planPdf, planSpread } from '@shared/exportPlan';
import { gridContext, applyCandidate, gridPhotos } from '@shared/spreadEdit';
import { layoutSpread, photoPlacement } from '@shared/layout';
import type { Frame, Photo, Project } from '@shared/model';
import { createProject } from '@shared/project';
import { renderSpread, writePdf } from '../src/workers/exportSpread';
import { makePhoto } from './fixtures/images';
import { fraveroProfile, tempDir } from './helpers';

const profile = fraveroProfile();
const canvas = { w: 574, h: 216 };

function softBook(photos: Photo[] = []): Project {
  const p = createProject({ name: 'Ana & Marko', profile, productId: 'soft-book', formatId: '30x20' }, 'id');
  return { ...p, photos, spreads: [{ id: 's1', mode: 'grid', frames: [], texts: [] }] };
}

const photo = (id: string, path: string, widthPx: number, heightPx: number): Photo => ({
  id,
  path,
  size: 1,
  mtime: 0,
  quickHash: id.padEnd(40, '0'),
  widthPx,
  heightPx,
  takenAt: `2026-06-20T12:00:0${id.length}`,
  faces: [],
});

/** Bounding box of the pixels close to `rgb` in a raw RGB image. */
function boxOf(
  data: Buffer,
  width: number,
  height: number,
  rgb: [number, number, number],
): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const d =
        Math.abs(data[i]! - rgb[0]) + Math.abs(data[i + 1]! - rgb[1]) + Math.abs(data[i + 2]! - rgb[2]);
      if (d < 60) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x + 1);
        y1 = Math.max(y1, y + 1);
      }
    }
  }
  return { x0, y0, x1, y1 };
}

describe('export plan', () => {
  it('takes the Soft book 30×20 size from the profile: 6780 × 2551 px at 300 DPI', () => {
    const size = exportSize(profile, softBook());
    expect(size).toMatchObject({ width: 6780, height: 2551, dpi: 300 });
  });

  it('names files {project}_{NN} and makes the name safe on Windows and macOS', () => {
    expect(exportFileName(fileStem('Ana & Marko'), 3, { fileType: 'jpg' })).toBe('Ana & Marko_03.jpg');
    expect(exportFileName(fileStem('A/B: C?'), 12, { fileType: 'tiff' })).toBe('A-B- C-_12.tif');
    expect(fileStem('  ')).toBe('album');
  });

  it('cuts a spread into a left and a right page, numbered by page', () => {
    const project = softBook();
    const size = exportSize(profile, project);
    const plan = planSpread(
      { ...project, spreads: [project.spreads[0]!, { ...project.spreads[0]!, id: 's2' }] },
      1,
      size,
      { fileType: 'jpg', split: 'page' },
      '/out',
      join,
    );
    expect(plan.files.map((f) => [f.path.split(/[\\/]/).pop(), f.left, f.width])).toEqual([
      ['Ana & Marko_03.jpg', 0, 3390],
      ['Ana & Marko_04.jpg', 3390, 3390],
    ]);
  });
});

describe('export rendering', () => {
  const COLORS: [string, [number, number, number]][] = [
    ['#d02020', [208, 32, 32]],
    ['#2040d0', [32, 64, 208]],
    ['#20a040', [32, 160, 64]],
    ['#e0c020', [224, 192, 32]],
  ];

  it('places every frame within 1 px of the editor and writes 6780 × 2551 at 300 DPI, sRGB', async () => {
    const dir = tempDir();
    const photos = await Promise.all(
      COLORS.map(async ([color], i) => {
        const [w, h] = i === 1 ? [400, 600] : [600, 400];
        const path = await makePhoto(join(dir, `${i}.jpg`), { width: w, height: h, color });
        return photo(`p${i}`, path, w, h);
      }),
    );
    let project = softBook(photos);
    const ctx = gridContext(project, canvas, 's1');
    for (const p of photos) {
      const best = layoutSpread(gridPhotos(project, 's1', p.id)!, ctx.zone, {
        gapMm: ctx.gapMm,
        gutterZoneMm: ctx.gutterZoneMm,
      })[0]!;
      project = applyCandidate(project, 's1', best);
    }
    project = { ...project, settings: { ...project.settings, background: '#ffffff' } };
    const size = exportSize(profile, project);
    const plan = planSpread(project, 0, size, { fileType: 'jpg', split: 'spread' }, dir, join);
    const [file] = await renderSpread(plan);

    const meta = await sharp(file).metadata();
    expect([meta.width, meta.height, meta.density, meta.format]).toEqual([6780, 2551, 300, 'jpeg']);
    expect(meta.icc).toBeDefined();

    const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    const sx = size.width / size.widthMm;
    const sy = size.height / size.heightMm;
    const frames = project.spreads[0]!.frames;
    expect(frames).toHaveLength(4);
    for (const frame of frames) {
      const rgb = COLORS[photos.findIndex((p) => p.id === frame.photoId)]![1];
      const box = boxOf(data, size.width, size.height, rgb);
      const { x, y, w, h } = frame.rect;
      expect(Math.abs(box.x0 - x * sx)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.y0 - y * sy)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.x1 - (x + w) * sx)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.y1 - (y + h) * sy)).toBeLessThanOrEqual(1);
    }
  }, 60_000);

  it('crops, zooms and rotates the photo as the editor does', async () => {
    const dir = tempDir();
    // Left half red, right half blue: the edge between them shows where the photo landed.
    const path = join(dir, 'halves.png');
    await sharp({ create: { width: 800, height: 400, channels: 3, background: '#2040d0' } })
      .composite([
        {
          input: await sharp({ create: { width: 400, height: 400, channels: 3, background: '#d02020' } })
            .png()
            .toBuffer(),
          left: 0,
          top: 0,
        },
      ])
      .png()
      .toFile(path);
    const p = photo('h', path, 800, 400);
    const base = softBook([p]);
    const size = exportSize(profile, base);
    const sx = size.width / size.widthMm;
    const sy = size.height / size.heightMm;

    const frameWith = (rotation: number): Frame => ({
      id: 'f',
      photoId: 'h',
      rect: { x: 100, y: 40, w: 120, h: 100 },
      crop: { zoom: 1.5, cx: 0.42, cy: 0.5, rotation },
    });
    const render = async (frame: Frame): Promise<Buffer> => {
      const project: Project = {
        ...base,
        spreads: [{ id: 's1', mode: 'free', frames: [frame], texts: [] }],
      };
      const plan = planSpread(project, 0, size, { fileType: 'tiff', split: 'spread' }, dir, join);
      const [file] = await renderSpread(plan);
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.density]).toEqual(['tiff', 300]);
      return (await sharp(file).raw().toBuffer({ resolveWithObject: true })).data;
    };

    // Unrotated: the red/blue edge is a vertical line inside the frame.
    const flat = frameWith(0);
    const place = photoPlacement(p, flat.rect, flat.crop);
    const edgeX = (flat.rect.x + place.left + 0.5 * place.width) * sx;
    const red = boxOf(await render(flat), size.width, size.height, [208, 32, 32]);
    expect(Math.abs(red.x1 - edgeX)).toBeLessThanOrEqual(1);
    expect(Math.abs(red.x0 - flat.rect.x * sx)).toBeLessThanOrEqual(1);

    // Turned 90° clockwise about the frame's centre: red goes on top, the edge is horizontal.
    const turned = frameWith(90);
    const tp = photoPlacement(p, turned.rect, turned.crop);
    const edgeY = (turned.rect.y + turned.rect.h / 2 + (0.5 - turned.crop.cx) * tp.width) * sy;
    const top = boxOf(await render(turned), size.width, size.height, [208, 32, 32]);
    expect(Math.abs(top.y0 - turned.rect.y * sy)).toBeLessThanOrEqual(1);
    expect(Math.abs(top.y1 - edgeY)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(top.x0 - turned.rect.x * sx)).toBeLessThanOrEqual(1);
    expect(Math.abs(top.x1 - (turned.rect.x + turned.rect.w) * sx)).toBeLessThanOrEqual(1);
  }, 60_000);

  it('draws black and white, the border and rounded corners, and leaves the original alone', async () => {
    const dir = tempDir();
    const path = await makePhoto(join(dir, 'red.jpg'), { width: 600, height: 400, color: '#d02020' });
    const original = readFileSync(path);
    const base = softBook([photo('r', path, 600, 400)]);
    const size = exportSize(profile, base);
    const px = size.width / size.widthMm;
    for (const rotation of [0, 10]) {
      const frame: Frame = {
        id: 'f',
        photoId: 'r',
        rect: { x: 300, y: 40, w: 90, h: 60 },
        crop: { zoom: 1.5, cx: 0.5, cy: 0.5, rotation },
        filter: 'bw',
        border: { widthMm: 3, color: '#2040d0' },
        radiusMm: 10,
      };
      const project: Project = {
        ...base,
        settings: { ...base.settings, background: '#ffffff' },
        spreads: [{ id: 's1', mode: 'free', frames: [frame], texts: [] }],
      };
      const plan = planSpread(project, 0, size, { fileType: 'tiff', split: 'spread' }, dir, join);
      const [file] = await renderSpread(plan);
      const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
      const at = (xMm: number, yMm: number): number[] => {
        const i = (Math.round(yMm * px) * size.width + Math.round(xMm * px)) * 3;
        return [data[i]!, data[i + 1]!, data[i + 2]!];
      };
      const blue = [32, 64, 208];
      // Grey photo in the middle: 0.2126 × 208 + (1 − 0.2126) × 32 ≈ 69 (JPEG source ±3).
      const [r, g, b] = at(345, 70);
      expect(Math.abs(r! - 69)).toBeLessThanOrEqual(3);
      expect([g, b]).toEqual([r, r]);
      // The border lies inside the edge, 3 mm wide.
      expect(at(345, 40.3)).toEqual(blue);
      expect(at(345, 42.7)).toEqual(blue);
      expect(at(345, 43.3)).toEqual([r, r, r]);
      expect(at(300.3, 70)).toEqual(blue);
      expect(at(389.7, 70)).toEqual(blue);
      // Corner: paper outside the 10 mm arc (it passes 2.93 mm from the corner on the diagonal).
      expect(at(302.6, 42.6)).toEqual([255, 255, 255]);
      expect(at(303.4, 43.4)).toEqual(blue);
      expect(at(387.4, 97.4)).toEqual([255, 255, 255]);
    }
    expect(readFileSync(path).equals(original)).toBe(true);
  }, 60_000);

  it('stops the spread with a message when a photo is missing', async () => {
    const dir = tempDir();
    const project: Project = {
      ...softBook([photo('m', join(dir, 'IMG_0001.jpg'), 600, 400)]),
      spreads: [
        {
          id: 's1',
          mode: 'free',
          texts: [],
          frames: [
            {
              id: 'f',
              photoId: 'm',
              rect: { x: 20, y: 20, w: 100, h: 60 },
              crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 },
            },
          ],
        },
      ],
    };
    const plan = planSpread(
      project,
      0,
      exportSize(profile, project),
      { fileType: 'jpg', split: 'spread' },
      dir,
      join,
    );
    await expect(renderSpread(plan)).rejects.toThrow('Photo not found: IMG_0001.jpg');
  });
});

describe('PDF export', () => {
  it('gives every lab PDF page the spread’s real size in mm (±0.1) and the client PDF 150 DPI images', async () => {
    const dir = tempDir();
    const path = await makePhoto(join(dir, 'a.jpg'), { width: 600, height: 400, color: '#7ab' });
    const project: Project = {
      ...softBook([photo('a', path, 600, 400)]),
      spreads: [
        {
          id: 's1',
          mode: 'free',
          texts: [],
          frames: [
            {
              id: 'f',
              photoId: 'a',
              rect: { x: 20, y: 20, w: 300, h: 150 },
              crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 },
            },
          ],
        },
      ],
    };
    const lab = exportSize(profile, project);
    for (const fileType of ['pdf', 'client-pdf'] as const) {
      const settings = { fileType, split: 'page' as const };
      const size = outputSize(lab, settings);
      const spread = planSpread(project, 0, size, settings, join(dir, fileType), join);
      expect(spread.files).toHaveLength(1);
      const [image] = await renderSpread(spread);
      const meta = await sharp(image).metadata();
      expect([meta.width, meta.height]).toEqual(fileType === 'pdf' ? [6780, 2551] : [3390, 1276]);

      const file = await writePdf(planPdf(project, size, settings, dir, [image!], join));
      expect(file.endsWith(fileType === 'pdf' ? 'Ana & Marko.pdf' : 'Ana & Marko_preview.pdf')).toBe(true);
      const doc = await PDFDocument.load(readFileSync(file));
      const page = doc.getPage(0);
      const mm = (pt: number): number => (pt / 72) * 25.4;
      expect(Math.abs(mm(page.getWidth()) - 574)).toBeLessThanOrEqual(0.1);
      expect(Math.abs(mm(page.getHeight()) - 216)).toBeLessThanOrEqual(0.1);
    }
  });
});
