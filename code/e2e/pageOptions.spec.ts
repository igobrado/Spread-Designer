import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from './launch';
import { clickMenu, stubSaveDialog } from './menu';
import { expectUndoTo, openAlbum, readProject, spreadIn } from './spreads';

test.setTimeout(90_000);

const paperWidth = (el: Element): number => (el as HTMLElement).offsetWidth;

test('a new album with an own size', async () => {
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = join(mkdtempSync(join(tmpdir(), 'sd-proj-')), 'Own.sdalbum');
  await page.getByRole('button', { name: 'New Project…' }).click();
  const dialog = page.getByRole('dialog', { name: 'New Project' });
  await dialog.getByLabel('Album name').fill('Own');
  await dialog.getByLabel('Lab').selectOption({ label: 'Custom size…' });
  // An own size has no product, format or paper to choose; going back to the lab brings them back.
  for (const label of ['Product', 'Format (cm)', 'Paper'])
    await expect(dialog.getByLabel(label)).toHaveCount(0);
  await dialog.getByLabel('Lab').selectOption({ index: 0 });
  await expect(dialog.getByLabel('Product')).toBeVisible();
  await expect(dialog.getByLabel('Format (cm)').locator('option', { hasText: 'Custom' })).toHaveCount(0);
  await dialog.getByLabel('Lab').selectOption({ label: 'Custom size…' });
  await dialog.getByLabel('Spread width (mm)').fill('10');
  await expect(dialog.getByRole('button', { name: 'Create…' })).toBeDisabled();
  await dialog.getByLabel('Spread width (mm)').fill('500,5');
  await dialog.getByLabel('Spread height (mm)').fill('250');
  await expect(dialog.getByTestId('custom-size-result')).toContainText('file 5911 × 2953 px');
  await stubSaveDialog(app, file);
  await dialog.getByRole('button', { name: 'Create…' }).click();
  await page.getByTestId('project-name').waitFor();
  expect(readProject(file).lab.customMm).toEqual([500.5, 250]);
  await expect(page.locator('.topbar-format').first()).toHaveText('Custom size · 500.5 × 250 mm');
  await app.close();
});

test('an own size, a layout to the page edge and a full first spread, each one undo step', async () => {
  const { app, page, file } = await openAlbum([['0', '1', '2'], ['3'], ['4']]);
  const start = spreadIn(file);
  const right = (): number => Math.max(...spreadIn(file).frames.map((f) => f.rect.x + f.rect.w));
  const left = (): number => Math.min(...spreadIn(file).frames.map((f) => f.rect.x));

  await page.getByTestId('page-to-edge').check();
  await expect.poll(right).toBeCloseTo(574, 4);
  expect(left()).toBeCloseTo(287, 4);
  const edge = spreadIn(file);

  await expect(page.getByTestId('blank-page')).toHaveCount(1);
  await page.getByTestId('page-both').check();
  await expect(page.getByTestId('blank-page')).toHaveCount(0);
  await expect.poll(left).toBeCloseTo(0, 4);
  expect(readProject(file).settings.firstSpreadFull).toBe(true);
  await expect(page.getByTestId('panel-spreads')).toContainText('pages 1–2');

  await clickMenu(app, 'album.changeFormat');
  const dialog = page.getByRole('dialog', { name: 'Change Format' });
  await dialog.getByLabel('Lab').selectOption({ label: 'Custom size…' });
  await expect(dialog.getByLabel('Product')).toHaveCount(0);
  await expect(dialog.getByLabel('Spread width (mm)')).toHaveValue('574');
  await dialog.getByLabel('Spread width (mm)').fill('500');
  await dialog.getByLabel('Spread height (mm)').fill('250');
  await dialog.getByRole('button', { name: 'Change Format' }).click();
  await expect.poll(() => readProject(file).lab.customMm).toEqual([500, 250]);
  await expect.poll(() => page.getByTestId('spread').evaluate(paperWidth)).toBe(500);
  await expect.poll(right).toBeCloseTo(500, 4);

  await clickMenu(app, 'edit.undo');
  await expectUndoTo(app, file, edge);
  await expectUndoTo(app, file, start);
  expect(readProject(file).settings.firstSpreadFull).toBeUndefined();

  // The middle spreads have no such choice; the last one does.
  await page.getByTestId('strip-photo').nth(3).click();
  await expect(page.getByTestId('page-both')).toHaveCount(0);
  await page.getByTestId('strip-photo').nth(4).click();
  await expect(page.getByText('Last spread uses both pages')).toBeVisible();
  await app.close();
});
