import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Frame, Project } from '../src/shared/model';
import { makePhoto, makePhotoFolder } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu, stubOpenDialog } from './menu';
import { createProjectViaUi, importFolder } from './project';

test.setTimeout(120_000);

const readProject = (file: string): Project => JSON.parse(readFileSync(file, 'utf-8')) as Project;
const cell = (page: Page, name: string) => page.getByTestId('photo-grid').getByRole('option', { name });

test('a moved folder of 100 photos is relinked with one choice', async () => {
  const root = mkdtempSync(join(tmpdir(), 'sd-relink-'));
  await makePhotoFolder(join(root, 'old', 'Wedding'), 100);

  let app = await launchApp();
  let page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Relink');
  await importFolder(page, join(root, 'old'), 100);
  await expect.poll(() => readProject(file).photos.length).toBe(100);
  await app.close();

  renameSync(join(root, 'old'), join(root, 'new'));

  app = await launchApp();
  page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await stubOpenDialog(app, file);
  await clickMenu(app, 'file.open');
  await expect(page.getByTestId('missing-notice')).toContainText('100 photos are missing.');
  await expect(cell(page, '0000.jpg').getByTestId('missing-badge')).toBeVisible();

  await stubOpenDialog(app, join(root, 'new', 'Wedding'));
  await page.getByTestId('missing-notice').getByRole('button', { name: 'Relink…' }).click();
  await expect(page.getByTestId('photo-message')).toHaveText(/Relinked 100 photos\./);
  await expect(page.getByTestId('missing-notice')).toHaveCount(0);
  await expect(cell(page, '0000.jpg').getByTestId('missing-badge')).toHaveCount(0);
  await expect
    .poll(() => readProject(file).photos.every((p) => p.path.startsWith(join(root, 'new', 'Wedding'))))
    .toBe(true);
  await app.close();
});

test('replacing with the edited version keeps the frame position and crop', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sd-edit-'));
  await makePhoto(join(dir, 'IMG_1.jpg'), { takenAt: '2026:06:20 14:00:00' });
  await makePhoto(join(dir, 'IMG_2.jpg'), { takenAt: '2026:06:20 14:01:00' });

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Edited');
  await importFolder(page, dir, 2);
  await expect.poll(() => readProject(file).photos.length).toBe(2);

  // Place IMG_1 in a frame with a custom crop (spreads are edited in later tasks) and reopen.
  const saved = readProject(file);
  const original = saved.photos.find((p) => p.path.endsWith('IMG_1.jpg'))!;
  const frame: Frame = {
    id: 'f1',
    photoId: original.id,
    rect: { x: 12, y: 10, w: 200, h: 150 },
    crop: { zoom: 1.6, cx: 0.35, cy: 0.6, rotation: 1.5 },
  };
  saved.spreads.push({ id: 's1', mode: 'free', texts: [], frames: [frame] });
  writeFileSync(file, JSON.stringify(saved));
  await app.evaluate(({ BrowserWindow }, path) => {
    BrowserWindow.getAllWindows()[0]!.webContents.send('project:open-request', path);
  }, file);
  await expect(cell(page, 'IMG_1.jpg').getByTestId('usage-count')).toHaveText('1');
  const oldSrc = await cell(page, 'IMG_1.jpg').locator('img').getAttribute('src');

  await makePhoto(join(dir, 'IMG_1-Edit.jpg'), { width: 100, height: 100, color: '#c33' });
  await cell(page, 'IMG_1.jpg').click();
  await cell(page, 'IMG_2.jpg').click({ modifiers: ['Shift'] });
  await clickMenu(app, 'photo.replaceEdited');
  await expect(page.getByTestId('photo-message').locator('span')).toHaveText(
    'Replaced with edited version: IMG_1-Edit.jpg. No edited version for: IMG_2.jpg.',
  );

  const edited = cell(page, 'IMG_1-Edit.jpg');
  await expect(edited.getByTestId('usage-count')).toHaveText('1');
  expect(await edited.locator('img').getAttribute('src')).not.toBe(oldSrc);
  await expect
    .poll(() => edited.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  await expect
    .poll(() => readProject(file).photos.find((p) => p.id === original.id)?.path)
    .toBe(join(dir, 'IMG_1-Edit.jpg'));
  const after = readProject(file);
  expect(after.photos.find((p) => p.id === original.id)).toMatchObject({
    widthPx: 100,
    heightPx: 100,
    takenAt: original.takenAt,
  });
  expect(after.spreads[0]!.frames[0]).toEqual(frame);
  await app.close();
});
