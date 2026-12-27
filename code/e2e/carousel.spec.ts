import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { makePhotoFolder } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu, stubOpenDialog, stubSaveDialog } from './menu';
import { importFolder } from './project';
import { centre, dragMouse, readProject } from './spreads';

const W = 91.44;

/** Drops photo `n` of the strip on slide `slide` (1-based), which must be in view. */
async function dropOn(page: Page, n: number, slide: number, slides: number): Promise<void> {
  const paper = page.getByTestId('spread');
  const box = (await paper.boundingBox())!;
  await page
    .getByTestId('photo-grid')
    .getByRole('option')
    .nth(n)
    .dragTo(paper, {
      targetPosition: { x: ((slide - 0.5) * box.width) / slides, y: box.height / 2 },
      force: true,
    });
}

test('carousel: create, fill slides, stretch a photo over a cut, change the slides and export', async () => {
  const photos = mkdtempSync(join(tmpdir(), 'sd-car-photos-'));
  const out = mkdtempSync(join(tmpdir(), 'sd-car-out-'));
  const file = join(mkdtempSync(join(tmpdir(), 'sd-car-')), 'Story.sdalbum');
  await makePhotoFolder(photos, 3);
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();

  await page.getByRole('button', { name: 'New Project…' }).click();
  const dialog = page.getByRole('dialog', { name: 'New Project' });
  await dialog.getByRole('button', { name: 'Instagram Carousel' }).click();
  await dialog.getByLabel('Name').fill('Story');
  await stubSaveDialog(app, file);
  await dialog.getByLabel('Slides').fill('21');
  await dialog.getByRole('button', { name: 'Create…' }).click();
  await expect(dialog.getByRole('alert')).toContainText('from 2 to 20');
  await dialog.getByLabel('Slides').fill('3');
  await dialog.getByRole('button', { name: 'Create…' }).click();
  await expect(page.getByTestId('slide-count')).toHaveText('3 slides');
  await expect(page.getByTestId('guide-cut')).toHaveCount(2);
  await expect(page.getByTestId('blank-page')).toHaveCount(0);
  for (const id of ['mode-grid', 'auto-design', 'panel-spreads', 'module-review', 'background-spread'])
    await expect(page.getByTestId(id)).toHaveCount(0);

  await importFolder(page, photos, 3);
  await dropOn(page, 0, 1, 3);
  const frames = () => readProject(file).spreads[0]!.frames;
  await expect.poll(() => frames().map((f) => f.rect)).toEqual([{ x: 0, y: 0, w: W, h: 114.3 }]);

  // The right edge dragged near the next cut snaps to it: the photo now covers two slides.
  await page.getByTestId('frame').first().click();
  const handle = page.locator('[data-handle="e"]');
  const from = await centre(handle);
  const paper = (await page.getByTestId('spread').boundingBox())!;
  await dragMouse(page, from, { x: from.x + paper.width / 3 + 3, y: from.y });
  await expect.poll(() => frames()[0]!.rect.w).toBeCloseTo(2 * W, 3);

  // Album commands do nothing here.
  await clickMenu(app, 'album.addSpread');
  await expect(page.getByTestId('editor-notice')).toContainText('only in an album');
  expect(readProject(file).spreads).toHaveLength(1);

  await page.getByRole('button', { name: 'Remove the last slide' }).click();
  await expect(page.getByTestId('slide-count')).toHaveText('2 slides');
  await page.getByRole('button', { name: 'Add a slide at the end' }).click();
  await page.getByRole('button', { name: 'Add a slide at the end' }).click();
  await expect(page.getByTestId('slide-count')).toHaveText('4 slides');
  await clickMenu(app, 'text.add');
  await expect.poll(() => readProject(file).spreads[0]!.texts.length).toBe(1);
  await page.screenshot({ path: test.info().outputPath('carousel.png') });

  await clickMenu(app, 'file.export');
  const exporting = page.getByRole('dialog', { name: 'Export for Instagram' });
  await expect(exporting.getByTestId('export-size')).toHaveText('4 JPEG files, 1080 × 1350 px each, sRGB.');
  await stubOpenDialog(app, out);
  await exporting.getByRole('button', { name: 'Export…' }).click();
  await expect(page.getByTestId('export-progress')).toHaveText('Exported 4 of 4 slides');
  expect(readdirSync(out).sort()).toEqual([1, 2, 3, 4].map((n) => `Story_0${n}.jpg`));
  for (const name of readdirSync(out)) {
    const meta = await sharp(join(out, name)).metadata();
    expect([meta.width, meta.height]).toEqual([1080, 1350]);
  }
  await app.close();
});
