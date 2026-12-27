import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickMenu } from './menu';
import { stripNames } from './project';
import { openAlbum, readProject } from './spreads';

test.setTimeout(120_000);

const cell = (page: Page, name: string): Locator =>
  page.getByTestId('photo-grid').getByRole('option', { name });
/** Photos in the saved project; their order there depends on the import. */
const names = (file: string): string[] =>
  readProject(file)
    .photos.map((p) => basename(p.path))
    .sort();

test('photos are removed from the photo grid: unused at once, used after a question, both undone', async () => {
  const { app, page, file } = await openAlbum([['0', '1', '2'], ['1']]);
  const before = readProject(file);
  const all = ['0.jpg', '1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'];
  await expect(page.getByTestId('remove-photos')).toHaveCount(0);

  // A frame is selected on the spread, but Delete belongs to the photos clicked last.
  await page.getByTestId('frame').first().click();
  await expect(page.getByTestId('frame-properties')).toBeVisible();
  await cell(page, '3.jpg').click();
  await cell(page, '4.jpg').click({ modifiers: ['Shift'] });
  await expect(page.getByTestId('remove-photos')).toHaveText('Remove 2');
  await page.keyboard.press('Delete');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => names(file)).toEqual(['0.jpg', '1.jpg', '2.jpg', '5.jpg']);
  await expect(page.getByTestId('editor-notice')).toHaveText('2 photos removed. Undo brings them back.');
  await expect(page.getByTestId('photo-count')).toHaveText('4 photos');
  // Another press removes nothing: no photo is selected now.
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('frame')).toHaveCount(3);
  await clickMenu(app, 'edit.undo');
  await expect.poll(() => names(file)).toEqual(all);

  // A used photo leaves every spread it is on, after a question.
  await cell(page, '1.jpg').click();
  await page.getByTestId('remove-photos').click();
  const dialog = page.getByRole('dialog', { name: 'Remove Photo' });
  await expect(dialog).toContainText('in the album (spreads 1, 2)');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(names(file)).toEqual(all);
  await cell(page, '1.jpg').click();
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace'); // Not passed on to the spread behind the question.
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByTestId('frame')).toHaveCount(2);
  await expect.poll(() => readProject(file).spreads.map((s) => s.frames.length)).toEqual([2, 0]);
  expect(names(file)).toEqual(all.filter((n) => n !== '1.jpg'));
  await clickMenu(app, 'edit.undo');
  await expect.poll(() => readProject(file).spreads).toEqual(before.spreads);
  expect(readProject(file).photos).toEqual(before.photos);

  // The files are not touched.
  for (const p of before.photos) expect(existsSync(p.path)).toBe(true);

  // On the spread Delete still removes only the frame.
  await page.getByTestId('frame').first().click();
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('frame')).toHaveCount(2);
  await expect.poll(() => names(file)).toEqual(all);
  await app.close();
});

test('removing in the Library, from the menu, with filters and with a locked frame', async () => {
  const { app, page, file } = await openAlbum([['0']], {
    edit: (p) => ({
      ...p,
      photos: p.photos.map((x) => (x.path.endsWith('5.jpg') ? { ...x, color: 'red' as const } : x)),
      spreads: p.spreads.map((s) => ({ ...s, frames: s.frames.map((f) => ({ ...f, locked: true })) })),
    }),
  });
  await clickMenu(app, 'photo.remove');
  await expect(page.getByTestId('editor-notice')).toHaveText('Select the photos to remove first.');

  // Selected photos that the filter hides stay.
  await clickMenu(app, 'view.library');
  await cell(page, '3.jpg').click();
  await cell(page, '5.jpg').click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Red', exact: true }).click();
  await expect(page.getByTestId('remove-photos')).toHaveText('Remove');
  await clickMenu(app, 'photo.remove');
  await expect.poll(() => names(file)).toEqual(['0.jpg', '1.jpg', '2.jpg', '3.jpg', '4.jpg']);
  await page.getByRole('button', { name: 'Clear filters' }).click();

  // A photo in a locked frame stays, the others go.
  await cell(page, '0.jpg').click();
  await cell(page, '1.jpg').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Delete');
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByTestId('editor-notice')).toContainText('A photo in a locked frame stays.');
  await expect.poll(() => names(file)).toEqual(['0.jpg', '2.jpg', '3.jpg', '4.jpg']);
  expect(await stripNames(page)).toEqual(['0.jpg', '2.jpg', '3.jpg', '4.jpg']);
  await app.close();
});
