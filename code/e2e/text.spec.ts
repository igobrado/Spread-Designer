import { join } from 'node:path';
import sharp from 'sharp';
import { expect, test, type Page } from '@playwright/test';
import { MM_PER_PT } from '../src/shared/text';
import { clickMenu } from './menu';
import { openAlbum, openGridSpread, readProject, spreadIn } from './spreads';

test.setTimeout(120_000);

const zoomOf = async (page: Page): Promise<number> =>
  Number(await page.getByTestId('spread-stage').getAttribute('data-zoom'));

test('a text box sits where the model says, at its size in points; typing is one undo step', async () => {
  const { app, page, file } = await openGridSpread(['0']);
  await clickMenu(app, 'text.add');
  const el = page.getByTestId('text-box');
  await expect(el).toHaveCount(1);
  await page.getByTestId('text-size').fill('36');
  await expect.poll(() => spreadIn(file).texts[0]?.fontSizePt).toBe(36);

  const box = spreadIn(file).texts[0]!;
  const zoom = await zoomOf(page);
  const paper = (await page.getByTestId('spread').boundingBox())!;
  const r = (await el.boundingBox())!;
  // Position and size on screen, back in mm: within 0.5 mm of the model.
  expect(Math.abs((r.x - paper.x) / zoom - box.rect.x)).toBeLessThan(0.5);
  expect(Math.abs((r.y - paper.y) / zoom - box.rect.y)).toBeLessThan(0.5);
  expect(Math.abs(r.width / zoom - box.rect.w)).toBeLessThan(0.5);
  expect(Math.abs(r.height / zoom - box.rect.h)).toBeLessThan(0.5);
  // Font size: 1 unit on the stage is 1 mm.
  const fontMm = await el.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(fontMm).toBeCloseTo(36 * MM_PER_PT, 2);

  const before = spreadIn(file);
  await el.dblclick();
  await page.keyboard.type('Ana & Marko');
  await page.keyboard.press('Escape');
  await expect.poll(() => spreadIn(file).texts[0]?.text).toBe('Ana & Marko');
  await expect(el).toHaveText('Ana & Marko');
  await clickMenu(app, 'edit.undo');
  await expect.poll(() => spreadIn(file)).toEqual(before);
  await expect(el).toHaveText('Text');
  await app.close();
});

test('warns when a font used in the project is not installed', async () => {
  const { page, app } = await openAlbum([['0']], {
    edit: (p) => ({
      ...p,
      spreads: p.spreads.map((s) => ({
        ...s,
        texts: [
          {
            id: 't1',
            rect: { x: 100, y: 50, w: 100, h: 20 },
            text: 'Hello',
            fontFamily: 'No Such Font 123',
            fontSizePt: 20,
            lineHeight: 1.2,
            align: 'left',
            color: '#000000',
          },
        ],
      })),
    }),
  });
  await page.getByTestId('text-box').click();
  await expect(page.getByTestId('font-missing')).toContainText('No Such Font 123');
  await app.close();
});

test('the eyedropper picks the preview pixel under the pointer', async () => {
  // Photo 0: left half red, right half blue.
  const { app, page, file } = await openAlbum([['0']], {
    prepare: async (dir) => {
      await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#c82828' } })
        .composite([
          {
            input: { create: { width: 1500, height: 2000, channels: 3, background: '#2848c8' } },
            left: 1500,
            top: 0,
          },
        ])
        .withExif({ IFD0: { DateTime: '2026:06:20 12:00:00' } })
        .jpeg({ quality: 95 })
        .toFile(join(dir, '0.jpg'));
    },
  });
  const frame = page.getByTestId('frame').first();
  const b = (await frame.boundingBox())!;
  const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const near = (hex: string | undefined, want: string): boolean =>
    !!hex && channels(hex).every((c, i) => Math.abs(c - channels(want)[i]!) <= 8);

  await page.getByTestId('background-spread-pick').click();
  await page.mouse.click(b.x + b.width * 0.25, b.y + b.height / 2);
  await expect.poll(() => near(readProject(file).spreads[0]!.background, '#c82828')).toBe(true);

  await page.getByTestId('background-album-pick').click();
  await page.mouse.click(b.x + b.width * 0.75, b.y + b.height / 2);
  await expect.poll(() => near(readProject(file).settings.background, '#2848c8')).toBe(true);
  await app.close();
});
