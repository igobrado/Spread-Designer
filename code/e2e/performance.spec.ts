import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { autoDesign } from '../src/shared/layout';
import type { Photo, Project } from '../src/shared/model';
import { createProject } from '../src/shared/project';
import { cachePaths } from '../src/workers/cachePaths';
import { processImage } from '../src/workers/imageProcessing';
import { fraveroProfile } from '../tests/helpers';
import { makePhotoFolder } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu } from './menu';

test.setTimeout(600_000);

/** Targets from the feature list (G4), measured in the running app. */
const OPEN_2000_MS = 3000;
const DESIGN_40_MS = 5000;

const canvas = { w: 574, h: 216 };

/**
 * 2000 photos as after an import: thumbnails, previews and detected faces (none in these test
 * photos) are in the app's cache.
 */
async function library(cacheDir: string): Promise<Photo[]> {
  const dir = mkdtempSync(join(tmpdir(), 'sd-perf-photos-'));
  const paths = await makePhotoFolder(dir, 2000);
  const photos: Photo[] = [];
  for (let i = 0; i < paths.length; i += 50) {
    const done = await Promise.all(paths.slice(i, i + 50).map((p) => processImage(p, cacheDir)));
    done.forEach(({ photo }, j) => {
      writeFileSync(cachePaths(cacheDir, photo.quickHash).faces, '[]');
      photos.push({ ...photo, id: `p${i + j}` });
    });
  }
  return photos;
}

function album(photos: Photo[], designed: number): Project {
  const base = createProject(
    { name: 'Perf', profile: fraveroProfile(), productId: 'soft-book', formatId: '30x20' },
    'perf',
  );
  const { settings } = base;
  const spreads = designed
    ? autoDesign(photos.slice(0, designed), {
        canvas,
        marginMm: settings.marginMm,
        gapMm: settings.gapMm,
        gutterZoneMm: settings.gutterZoneMm,
        photosPerSpread: { min: 4, max: 8 },
        targetSpreads: 40,
        productSpreads: { min: 12, max: 60 },
      }).spreads
    : [];
  return { ...base, photos, spreads };
}

async function open(app: ElectronApplication, file: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, path) => {
    BrowserWindow.getAllWindows()[0]!.webContents.send('project:open-request', path);
  }, file);
}

const firstPhotoShown = (page: Page): Promise<boolean> =>
  page.$$eval(
    '[data-testid="frame"] img',
    (imgs) =>
      imgs.length > 0 &&
      imgs.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0),
  );

test('a 2000-photo project opens in under 3 s; auto-design of 40 spreads takes under 5 s', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'sd-perf-'));
  const photos = await library(join(userData, 'cache'));
  const folder = mkdtempSync(join(tmpdir(), 'sd-perf-proj-'));
  const big = join(folder, 'Perf.sdalbum');
  writeFileSync(big, JSON.stringify(album(photos, 300)));
  const small = join(folder, 'Design.sdalbum');
  writeFileSync(small, JSON.stringify({ ...album(photos.slice(0, 300), 0), name: 'Design' }));

  const app = await launchApp(userData);
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();

  // Open: from the request until the album, the library and the first spread's photos are shown.
  let started = Date.now();
  await open(app, big);
  await expect(page.getByTestId('spreads-summary')).toHaveText('40 spreads', { timeout: 30_000 });
  const tSummary = Date.now() - started;
  await expect(page.getByTestId('photo-count')).toHaveText('2000 photos', { timeout: 30_000 });
  const tCount = Date.now() - started;
  await expect.poll(() => firstPhotoShown(page), { intervals: [20], timeout: 30_000 }).toBe(true);
  const openMs = Date.now() - started;
  console.log(`PHASES summary ${tSummary} count ${tCount} photos ${openMs}`);

  // Auto-design: 300 photos into 40 spreads, from the click until the album is there.
  await open(app, small);
  await expect(page.getByTestId('project-name')).toHaveText('Design');
  await expect(page.getByTestId('photo-count')).toHaveText('300 photos');
  await clickMenu(app, 'album.autoDesign');
  const dialog = page.getByRole('dialog', { name: 'Auto Design Album' });
  await dialog.getByLabel('Spreads').fill('40');
  await dialog.getByLabel('Min photos per spread').fill('4');
  await dialog.getByLabel('Max photos per spread').fill('8');
  started = Date.now();
  await dialog.getByRole('button', { name: 'Design Album' }).click();
  await expect(page.getByTestId('spreads-summary')).toHaveText('40 spreads', { timeout: 30_000 });
  await expect.poll(() => firstPhotoShown(page), { intervals: [20], timeout: 30_000 }).toBe(true);
  const designMs = Date.now() - started;

  console.log(`PERF open 2000 photos: ${openMs} ms; auto-design 40 spreads: ${designMs} ms`);
  expect(openMs).toBeLessThan(OPEN_2000_MS);
  expect(designMs).toBeLessThan(DESIGN_40_MS);
  await app.close();
});
