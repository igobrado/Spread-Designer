import { readFileSync, writeFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Project } from '../src/shared/model';
import { makePhoto, makePhotoFolder } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu } from './menu';
import { createProjectViaUi, importFolder, stripNames } from './project';
import { openAlbum } from './spreads';

test.setTimeout(240_000);

const cell = (page: Page, name: string) => page.getByTestId('photo-grid').getByRole('option', { name });

test('scrolls 2000 photos without long tasks', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sd-strip-'));
  await makePhotoFolder(dir, 2000);

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await createProjectViaUi(app, page, 'Scroll Test');
  await importFolder(page, dir, 2000, 180_000);

  // The browser under the spreads mounts only the rows in view.
  const strip = page.getByTestId('photo-grid');
  expect(await strip.getByRole('option').count()).toBeLessThan(150);
  await strip.evaluate((grid) => (grid.scrollTop = grid.scrollHeight));
  await expect(cell(page, '1999.jpg')).toBeVisible();
  expect(await strip.getByRole('option').count()).toBeLessThan(150);

  // The Library grid mounts only the rows in view.
  await page.getByTestId('module-library').click();
  expect(await page.getByTestId('photo-grid').getByRole('option').count()).toBeLessThan(200);
  // Full rows reach the right edge of the grid.
  const free = await page.getByTestId('photo-grid').evaluate((grid) => {
    const boxes = [...grid.querySelectorAll('[role="option"]')].map((o) => o.getBoundingClientRect());
    const rowEnd = Math.max(...boxes.filter((b) => b.top === boxes[0]!.top).map((b) => b.right));
    return (
      grid.getBoundingClientRect().left +
      grid.clientWidth -
      parseFloat(getComputedStyle(grid).paddingRight) -
      rowEnd
    );
  });
  expect(Math.abs(free)).toBeLessThan(2);
  // Measure scrolling, not the first paint of the grid that just opened.
  await page.waitForTimeout(1000);

  const longTasks = await page.getByTestId('photo-grid').evaluate(async (grid) => {
    const durations: number[] = [];
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) durations.push(entry.duration);
    });
    observer.observe({ type: 'longtask' });
    // Scroll down to the end and back, a little more every frame, for about four seconds.
    await new Promise<void>((done) => {
      let direction = 1;
      const started = performance.now();
      const step = (): void => {
        grid.scrollTop += direction * 160;
        if (grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 1) direction = -1;
        if (performance.now() - started > 4000) done();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    await new Promise((r) => setTimeout(r, 200));
    observer.disconnect();
    return durations;
  });
  expect(longTasks, `long tasks: ${longTasks.join(', ')} ms`).toEqual([]);

  // The last photo is reachable and its thumbnail loads.
  await page.getByTestId('photo-grid').evaluate((grid) => (grid.scrollTop = grid.scrollHeight));
  const last = cell(page, '1999.jpg').locator('img');
  await expect.poll(() => last.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await app.close();
});

test('camera clocks, marks, usage and combined filters', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sd-cams-'));
  const canon = { make: 'Canon', model: 'R5' };
  const sony = { make: 'Sony', model: 'A7' }; // its clock is two minutes behind
  await Promise.all([
    makePhoto(join(dir, 'a1.jpg'), { ...canon, takenAt: '2026:06:20 14:00:00' }),
    makePhoto(join(dir, 'a2.jpg'), { ...canon, takenAt: '2026:06:20 14:01:00', width: 80, height: 120 }),
    makePhoto(join(dir, 'a3.jpg'), { ...canon, takenAt: '2026:06:20 14:02:00' }),
    makePhoto(join(dir, 'b1.jpg'), { ...sony, takenAt: '2026:06:20 13:59:30' }),
    makePhoto(join(dir, 'b2.jpg'), { ...sony, takenAt: '2026:06:20 14:00:30' }),
  ]);

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Cameras');
  await importFolder(page, dir, 5);
  expect(await stripNames(page)).toEqual(['b1.jpg', 'a1.jpg', 'b2.jpg', 'a2.jpg', 'a3.jpg']);

  // Correcting the Sony clock moves only Sony photos; Canon keeps its order.
  await clickMenu(app, 'photo.cameraClocks');
  const clocks = page.getByRole('dialog', { name: 'Camera Clocks' });
  await clocks.getByLabel('Offset (h:mm:ss): Sony A7').fill('+0:02:00');
  await clocks.getByRole('button', { name: 'Apply' }).click();
  await expect(clocks).toHaveCount(0);
  expect(await stripNames(page)).toEqual(['a1.jpg', 'a2.jpg', 'b1.jpg', 'a3.jpg', 'b2.jpg']);

  // Ratings, labels and the hero flag from the keyboard, on the selection.
  await cell(page, 'a1.jpg').click();
  await cell(page, 'a2.jpg').click({ modifiers: ['Shift'] });
  await page.keyboard.press('4');
  await cell(page, 'b1.jpg').click();
  await page.keyboard.press('5');
  await cell(page, 'a3.jpg').click();
  await page.keyboard.press('2');
  await cell(page, 'b2.jpg').click();
  await page.keyboard.press('h');
  await page.keyboard.press('6');
  await expect(cell(page, 'b2.jpg').getByTestId('hero-flag')).toBeVisible();
  await expect(cell(page, 'b2.jpg').locator('.thumb-label[data-color="red"]')).toBeVisible();

  // Put b1 on a spread through the file (spreads are edited in later tasks) and reopen it.
  await expect
    .poll(() => {
      const saved = JSON.parse(readFileSync(file, 'utf-8')) as Project;
      return saved.photos.filter((p) => p.rating || p.hero).length;
    })
    .toBe(5);
  const saved = JSON.parse(readFileSync(file, 'utf-8')) as Project;
  expect(saved.settings.cameraOffsetsSec).toEqual({ 'Sony A7': 120 });
  const b1 = saved.photos.find((p) => p.path.endsWith('b1.jpg'))!;
  saved.spreads.push({
    id: 's1',
    mode: 'free',
    texts: [],
    frames: [
      {
        id: 'f1',
        photoId: b1.id,
        rect: { x: 0, y: 0, w: 100, h: 100 },
        crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 },
      },
    ],
  });
  writeFileSync(file, JSON.stringify(saved));
  await app.evaluate(({ BrowserWindow }, path) => {
    BrowserWindow.getAllWindows()[0]!.webContents.send('project:open-request', path);
  }, file);
  await expect(cell(page, 'b1.jpg').getByTestId('usage-count')).toHaveText('1');

  // Filters combine: 4+ stars and unused, then portrait on top.
  await page.getByTestId('filter-menu').click();
  await page.getByRole('button', { name: '4 ★ or more' }).click();
  expect(await stripNames(page)).toEqual(['a1.jpg', 'a2.jpg', 'b1.jpg']);
  await page.getByRole('button', { name: /^Unused/ }).click();
  expect(await stripNames(page)).toEqual(['a1.jpg', 'a2.jpg']);
  await expect(page.getByTestId('photo-count')).toHaveText('2 of 5 photos');
  await page.getByTestId('filter-menu').click();
  await page.getByRole('button', { name: 'Portrait' }).click();
  expect(await stripNames(page)).toEqual(['a2.jpg']);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('filter-popover')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByTestId('photo-count')).toHaveText('5 photos');

  // The label and the sort too; the same star or label again clears it. The Library shows the same.
  await clickMenu(app, 'view.library');
  await page.getByRole('button', { name: 'Red', exact: true }).click();
  await expect(page.getByTestId('photo-count')).toHaveText('1 of 5 photos');
  expect(await stripNames(page)).toEqual(['b2.jpg']);
  await page.getByRole('button', { name: 'Red', exact: true }).click();
  await page.getByRole('button', { name: 'File name' }).click();
  expect(await stripNames(page)).toEqual(['a1.jpg', 'a2.jpg', 'a3.jpg', 'b1.jpg', 'b2.jpg']);

  // The details of a photo lead to the spread it is on.
  await cell(page, 'b1.jpg').click();
  await page.getByTestId('photo-info').getByRole('button', { name: 'Spread 1' }).click();
  await expect(page.getByTestId('spread-position')).toHaveText('Spread 1 of 1');

  await app.close();
});

test('the filter closes with a click outside', async () => {
  const { app, page } = await openAlbum([['0']]);
  await page.getByTestId('filter-menu').click();
  await expect(page.getByTestId('filter-popover')).toBeVisible();
  await page.getByTestId('project-name').click();
  await expect(page.getByTestId('filter-popover')).toHaveCount(0);
  await app.close();
});
