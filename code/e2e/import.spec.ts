import { readdirSync, readFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { makeCorrupt, makePhotoFolder } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu } from './menu';
import { createProjectViaUi } from './project';

test.setTimeout(180_000);

function countCacheFiles(dir: string): number {
  return readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.jpg')).length;
}

test('imports 1000 photos without blocking the UI, reuses the cache and reports broken files', async () => {
  const photos = mkdtempSync(join(tmpdir(), 'sd-photos-'));
  await makePhotoFolder(photos, 1000);
  makeCorrupt(join(photos, 'broken.jpg'));

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Import Test');

  await page.evaluate(
    (dir) =>
      (
        globalThis as unknown as { api: { photos: { import(p: string[]): Promise<unknown> } } }
      ).api.photos.import([dir]),
    photos,
  );
  await expect(page.getByTestId('import-progress')).toBeVisible();

  // The UI keeps responding while photos are being processed.
  const started = Date.now();
  await clickMenu(app, 'view.toggleRightPanel');
  await expect(page.getByTestId('panel-right')).toHaveCount(0);
  expect(Date.now() - started).toBeLessThan(1000);
  await clickMenu(app, 'view.toggleRightPanel');

  await expect(page.getByTestId('import-progress')).toHaveCount(0, { timeout: 120_000 });
  await expect(page.getByTestId('photo-grid').locator('img')).toHaveCount(1000);
  await expect(page.getByTestId('import-errors')).toContainText('1 could not be imported');

  // Thumbnails load through sdimg:// from the cache.
  const firstThumb = page.getByTestId('photo-grid').locator('img').first();
  await expect
    .poll(() => firstThumb.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  // Autosave wrote the photos to the project file.
  await expect
    .poll(() => (JSON.parse(readFileSync(file, 'utf-8')) as { photos: unknown[] }).photos.length, {
      timeout: 10_000,
    })
    .toBe(1000);

  // Importing the same folder again adds nothing and makes no new cache files.
  const userData = await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'));
  const cacheBefore = countCacheFiles(join(userData, 'cache'));
  expect(cacheBefore).toBe(2000);
  await page.evaluate(
    (dir) =>
      (
        globalThis as unknown as { api: { photos: { import(p: string[]): Promise<unknown> } } }
      ).api.photos.import([dir]),
    photos,
  );
  await expect(page.getByTestId('import-progress')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.getByTestId('photo-grid').locator('img')).toHaveCount(1000);
  expect(countCacheFiles(join(userData, 'cache'))).toBe(cacheBefore);

  await app.close();
});

test('sdimg:// serves only well-formed cache keys', async () => {
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  // Requests go through the registered protocol handler, as image loads from the renderer do.
  const statuses = await app.evaluate(async ({ session }) => {
    const urls = [
      'sdimg://thumb/..%2F..%2Fsettings.json',
      'sdimg://other/0123456789012345678901234567890123456789',
      'sdimg://thumb/abc',
    ];
    return Promise.all(
      urls.map((u) =>
        session.defaultSession.fetch(u).then(
          (r) => r.status,
          () => 0,
        ),
      ),
    );
  });
  expect(statuses).toEqual([404, 404, 404]);
  await app.close();
});
