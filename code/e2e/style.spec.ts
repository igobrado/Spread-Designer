import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { Frame } from '../src/shared/model';
import { expectUndoTo, openAlbum, readProject, spreadIn } from './spreads';

let app: ElectronApplication | undefined;

test.afterEach(async () => {
  await app?.close();
  app = undefined;
});

const setSlider = (page: Page, id: string, value: number): Promise<void> =>
  page.getByTestId(id).fill(String(value));

test('black and white, border and corners show everywhere and undo step by step', async () => {
  const opened = await openAlbum([['0', '1', '2'], ['3']]);
  app = opened.app;
  const { page, file } = opened;
  const frame = page.getByTestId('frame').first();
  const id = (await frame.getAttribute('data-frame-id'))!;
  const saved = (): Frame => spreadIn(file).frames.find((f) => f.id === id)!;
  const size = await frame.boundingBox();
  const plain = spreadIn(file);

  await frame.click();
  await page.getByTestId('style-bw').check();
  await expect.poll(() => saved().filter).toBe('bw');
  await expect(frame.locator('img')).toHaveCSS('filter', 'grayscale(1)');
  await expect(page.getByTestId('crop-stage').locator('img').first()).toHaveCSS('filter', 'grayscale(1)');
  const bw = spreadIn(file);

  await setSlider(page, 'style-borderMm', 2);
  await expect.poll(() => saved().border).toEqual({ widthMm: 2, color: '#000000' });
  await expect(frame.getByTestId('frame-border')).toHaveCSS('box-shadow', /0px 0px 0px 2px inset/);
  // The border lies inside the frame: nothing moves.
  expect(await frame.boundingBox()).toEqual(size);
  await expectUndoTo(app, file, bw);
  await expectUndoTo(app, file, plain);

  await setSlider(page, 'style-radiusMm', 5);
  await setSlider(page, 'style-borderMm', 2);
  await page.getByTestId('style-border-colour').fill('#ffcc00');
  await expect.poll(() => saved()).toMatchObject({ radiusMm: 5, border: { widthMm: 2, color: '#ffcc00' } });
  await expect(frame.locator('.frame-picture')).toHaveCSS('border-radius', '5px');

  // Review draws the same look, in proportion to the small spread.
  await page.getByTestId('module-review').click();
  const paper = page.locator('.spread-thumb-paper').first();
  const width = (await paper.boundingBox())!.width;
  const radius = await paper
    .locator('.spread-thumb-frame')
    .evaluateAll((els) => Math.max(...els.map((e) => parseFloat(getComputedStyle(e).borderRadius) || 0)));
  expect(Math.abs(radius - (5 / 574) * width)).toBeLessThan(0.1);
  expect(readProject(file).schemaVersion).toBe(1);
});
