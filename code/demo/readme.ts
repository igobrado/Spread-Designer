import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test as base, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { launchApp } from '../e2e/launch';
import { clickMenu, stubOpenDialog, stubSaveDialog } from '../e2e/menu';
import { createProjectViaUi, importFolder } from '../e2e/project';
import { centre } from '../e2e/spreads';
import { Recorder } from './recorder';
import { makeWeddingPhotos, PHOTO_COUNT } from './scenes';

const OUT = resolve(__dirname, '../../docs/images');

const openSpread = async (app: ElectronApplication, page: Page, index: number): Promise<void> => {
  await clickMenu(app, 'view.design');
  await page.getByTestId('photo-group').nth(index).scrollIntoViewIfNeeded();
  await page.getByTestId('spread-thumb').nth(index).click();
  await expect(page.getByTestId('spread-thumb').nth(index)).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(500);
};

interface Demo {
  app: ElectronApplication;
  page: Page;
  rec: Recorder;
  photos: string;
}

/* eslint-disable no-empty-pattern -- Playwright reads a fixture's dependencies from this pattern. */
/** The app at a fixed size; the photos are drawn once per worker. */
const test = base.extend<Demo, { photoDir: string }>({
  photoDir: [
    async ({}, use) => {
      const dir = mkdtempSync(join(tmpdir(), 'sd-demo-photos-'));
      await makeWeddingPhotos(dir);
      await use(dir);
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  photos: async ({ photoDir }, use) => use(photoDir),
  app: async ({}, use) => {
    const app = await launchApp();
    await use(app);
    await app.close();
  },
  page: async ({ app }, use) => {
    const page = await app.firstWindow();
    page.setDefaultTimeout(10_000);
    await page.getByTestId('app-version').waitFor();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    await page.waitForTimeout(500);
    await use(page);
  },
  rec: async ({ page }, use) => {
    mkdirSync(OUT, { recursive: true });
    const rec = new Recorder(page, OUT);
    await rec.showPointer();
    await use(rec);
  },
});

const ALBUM = 'Ana & Marko';
/** A spread in the middle of the designed album, with three photos in a row. */
const THREE_PHOTOS = 1;
const frames = (page: Page): Locator => page.getByTestId('spread').getByTestId('frame');

async function importedAlbum(app: ElectronApplication, page: Page, photos: string): Promise<void> {
  await createProjectViaUi(app, page, ALBUM);
  await importFolder(page, photos, PHOTO_COUNT);
}

async function designedAlbum(app: ElectronApplication, page: Page, photos: string): Promise<void> {
  await importedAlbum(app, page, photos);
  await clickMenu(app, 'album.autoDesign');
  await page.getByRole('dialog').getByRole('button', { name: 'Design Album' }).click();
  await expect(page.getByTestId('spreads-summary')).toHaveText(/\d+ spreads/);
}

test('new album', async ({ app, page, rec, photos }) => {
  await stubSaveDialog(app, join(mkdtempSync(join(tmpdir(), 'sd-demo-')), `${ALBUM}.sdalbum`));
  await stubOpenDialog(app, photos);
  rec.start();
  await rec.pause();
  await rec.click(page.getByRole('button', { name: 'New Project…' }));
  const create = page.getByRole('dialog', { name: 'New Project' });
  await rec.click(create.getByLabel('Album name'));
  await create.getByLabel('Album name').pressSequentially(ALBUM, { delay: 60 });
  await rec.moveTo(create.getByLabel('Product'));
  await create.getByLabel('Product').selectOption({ label: 'Soft book' });
  await rec.pause();
  await rec.moveTo(create.getByLabel('Format (cm)'));
  await create.getByLabel('Format (cm)').selectOption({ label: '30x20 — 574 × 216 mm' });
  await rec.pause();
  await rec.click(create.getByRole('button', { name: 'Create…' }));
  await page.getByTestId('project-name').waitFor();
  await rec.click(page.getByRole('button', { name: /^Import/ }).first());
  await expect(page.getByTestId('photo-count')).toHaveText(`${PHOTO_COUNT} photos`, { timeout: 60_000 });
  await expect(page.getByTestId('import-progress')).toHaveCount(0, { timeout: 60_000 });
  await rec.pause(1000);
  await rec.stop('01-new-album');
});

test('auto design', async ({ app, page, rec, photos }) => {
  await importedAlbum(app, page, photos);
  rec.start();
  await rec.pause();
  await rec.click(page.getByTestId('auto-design'));
  const design = page.getByRole('dialog', { name: 'Auto Design Album' });
  await rec.pause(700);
  await rec.click(design.getByRole('button', { name: 'Design Album' }));
  await expect(page.getByTestId('spreads-summary')).toHaveText(/\d+ spreads/);
  await rec.pause(1200);
  for (let i = 0; i < 3; i++) {
    await clickMenu(app, 'view.nextSpread');
    await rec.pause(900);
  }
  await rec.stop('02-auto-design');
});

test('layouts', async ({ app, page, rec, photos }) => {
  await designedAlbum(app, page, photos);
  await openSpread(app, page, THREE_PHOTOS);
  rec.start();
  await rec.pause();
  const variants = page.getByTestId('layout-variant');
  await rec.click(page.getByTestId('layouts-toggle'));
  await variants.first().waitFor();
  for (const i of [1, 2, 0]) {
    if ((await variants.count()) > i) await rec.click(variants.nth(i));
    await rec.pause(500);
  }
  await rec.drag(await centre(frames(page).first()), await centre(frames(page).last()));
  await rec.pause();
  const divider = page.getByTestId('divider').first();
  const row = ((await divider.getAttribute('class')) ?? '').includes('divider-row');
  const d = await centre(divider);
  await rec.drag(d, row ? { x: d.x + 45, y: d.y } : { x: d.x, y: d.y + 35 });
  await rec.pause();
  await rec.stop('03-layouts');
});

test('photo', async ({ app, page, rec, photos }) => {
  await designedAlbum(app, page, photos);
  await openSpread(app, page, THREE_PHOTOS);
  rec.start();
  await rec.click(await centre(frames(page).nth(1)));
  await page.keyboard.down('Control');
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, -14);
    await rec.pause(50);
  }
  await page.keyboard.up('Control');
  await rec.pause();
  const stage = await centre(page.getByTestId('crop-stage'));
  await rec.drag(stage, { x: stage.x + 40, y: stage.y + 10 });
  await rec.click(page.getByTestId('style-bw'));
  await rec.pause();
  for (const [id, value] of [
    ['style-borderMm', 3],
    ['style-radiusMm', 12],
  ] as const) {
    const slider = page.getByTestId(id);
    await rec.moveTo(slider);
    for (let v = 1; v <= value; v++) {
      await slider.fill(String(v));
      await rec.pause(60);
    }
    await rec.pause(400);
  }
  await rec.stop('04-photo');
});

test('page', async ({ app, page, rec, photos }) => {
  await designedAlbum(app, page, photos);
  await openSpread(app, page, 0);
  rec.start();
  await rec.pause();
  await rec.click(page.getByTestId('page-to-edge'));
  await rec.pause(1000);
  await rec.click(page.getByTestId('page-both'));
  await rec.pause(1000);
  await rec.stop('05-page');
});

test('photos', async ({ app, page, rec, photos }) => {
  await designedAlbum(app, page, photos);
  await openSpread(app, page, 2);
  rec.start();
  await rec.pause();
  await rec.drag(
    page.getByTestId('photo-group').nth(3).getByTestId('strip-photo').first(),
    page.getByTestId('spread'),
  );
  await rec.pause(900);
  const resizer = await centre(page.getByTestId('photos-resizer'));
  await rec.drag(resizer, { x: resizer.x, y: resizer.y + 110 });
  await rec.pause();
  await rec.stop('06-photos');
});

test('export', async ({ app, page, rec, photos }) => {
  await designedAlbum(app, page, photos);
  await stubOpenDialog(app, mkdtempSync(join(tmpdir(), 'sd-demo-out-')));
  rec.start();
  await rec.click(page.getByTestId('module-review'));
  await rec.pause(1200);
  await rec.click(page.getByTestId('topbar-export'));
  await rec.pause(900);
  await rec.click(
    page.getByRole('dialog', { name: 'Export for Lab' }).getByRole('button', { name: 'Export…' }),
  );
  await expect(page.getByTestId('export-progress')).toHaveText(/Exported (\d+) of \1 spreads/, {
    timeout: 120_000,
  });
  await rec.pause(900);
  await rec.stop('07-export');
});

test('still', async ({ app, page, photos }) => {
  await designedAlbum(app, page, photos);
  await openSpread(app, page, THREE_PHOTOS);
  await page.mouse.move(640, 60);
  await page.screenshot({ path: join(OUT, 'app-dark.png') });
  await page.getByTestId('theme-toggle').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, 'app-light.png') });
});
