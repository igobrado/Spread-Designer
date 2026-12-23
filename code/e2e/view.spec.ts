import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { launchApp } from './launch';
import { centre, dragMouse, expectUndoTo, openGridSpread, spreadIn } from './spreads';

const viewZoom = async (page: Page): Promise<number> =>
  Number(await page.getByTestId('spread-stage').getAttribute('data-zoom'));

/** What a trackpad pinch sends. */
const pinch = async (page: Page, at: { x: number; y: number }): Promise<void> => {
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down('Control');
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -60);
  await page.keyboard.up('Control');
};

test('pinch zooms the selected photo, and the spread when none is selected', async () => {
  const { app, page, file } = await openGridSpread();
  const start = spreadIn(file);
  const frame = page.locator(`[data-frame-id="${start.frames[0]!.id}"]`);
  const at = await centre(frame);
  const view = await viewZoom(page);

  await frame.click();
  await pinch(page, at);
  await expect.poll(() => spreadIn(file).frames[0]!.crop.zoom).toBeGreaterThan(1.3);
  expect(await viewZoom(page)).toBe(view);
  await expectUndoTo(app, file, start);

  // A click on the empty canvas clears the selection: now the spread zooms.
  const host = (await page.getByTestId('spread-host').boundingBox())!;
  await page.mouse.click(host.x + 5, host.y + 5);
  await pinch(page, at);
  await expect.poll(() => viewZoom(page)).toBeGreaterThan(view * 1.3);
  expect(spreadIn(file)).toEqual(start);
  await app.close();
});

test('dragging the photos down makes the spread larger; the height is kept', async () => {
  const { app, page } = await openGridSpread();
  const photos = page.getByTestId('panel-photos');
  const toolbar = page.locator('.photo-toolbar');
  const resizer = page.getByTestId('photos-resizer');
  const height = async (of = photos): Promise<number> => (await of.boundingBox())!.height;
  const usual = await height();
  const view = await viewZoom(page);

  const grip = await centre(resizer);
  await dragMouse(page, grip, { x: grip.x, y: grip.y + 100 });
  await expect.poll(height).toBeCloseTo(usual - 100, 0);
  await expect.poll(() => viewZoom(page)).toBeGreaterThan(view * 1.05);

  // It stops at the toolbar, and at the other end the spread keeps some room.
  let c = await centre(resizer);
  await dragMouse(page, c, { x: c.x, y: c.y + 2000 });
  await expect.poll(height).toBeCloseTo((await height(toolbar)) + 1, 0);
  c = await centre(resizer);
  await dragMouse(page, c, { x: c.x, y: 0 });
  await expect
    .poll(async () => (await page.getByTestId('spread-host').boundingBox())!.height)
    .toBeCloseTo(160, 0);

  await resizer.dblclick();
  await expect.poll(height).toBeCloseTo(usual, 0);
  await expect.poll(() => viewZoom(page)).toBeCloseTo(view, 2);

  // A view the user zoomed grows with the room as well.
  await pinch(page, await centre(page.getByTestId('spread-host')));
  const zoomed = await viewZoom(page);
  c = await centre(resizer);
  await dragMouse(page, c, { x: c.x, y: c.y + 100 });
  await expect.poll(() => viewZoom(page)).toBeGreaterThan(zoomed * 1.05);
  await app.close();
});

test('the height of the photos survives a restart', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'sd-e2e-'));
  const stored = (page: Page): Promise<string | null> =>
    page.evaluate(() => localStorage.getItem('design-photos-height'));
  let app = await launchApp(userData);
  let page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await page.evaluate(() => localStorage.setItem('design-photos-height', '123'));
  await app.close();
  app = await launchApp(userData);
  page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  expect(await stored(page)).toBe('123');
  await app.close();
});
