import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type ElectronApplication, type Page } from '@playwright/test';
import { stubSaveDialog } from './menu';

/** Creates a Soft book 30×20 project through the New Project dialog and returns its file path. */
export async function createProjectViaUi(
  app: ElectronApplication,
  page: Page,
  name = 'Test Album',
): Promise<string> {
  const file = join(mkdtempSync(join(tmpdir(), 'sd-proj-')), `${name}.sdalbum`);
  await page.getByRole('button', { name: 'New Project…' }).click();
  const dialog = page.getByRole('dialog', { name: 'New Project' });
  await dialog.getByLabel('Album name').fill(name);
  await dialog.getByLabel('Product').selectOption({ label: 'Soft book' });
  await dialog.getByLabel('Format (cm)').selectOption({ label: '30x20 — 574 × 216 mm' });
  await stubSaveDialog(app, file);
  await dialog.getByRole('button', { name: 'Create…' }).click();
  await page.getByTestId('project-name').waitFor();
  return file;
}

/** Imports `dir` and waits until the strip shows `expected` photos in total. */
export async function importFolder(
  page: Page,
  dir: string,
  expected: number,
  timeout = 60_000,
): Promise<void> {
  await page.evaluate(
    (path) =>
      (
        globalThis as unknown as { api: { photos: { import(p: string[]): Promise<unknown> } } }
      ).api.photos.import([path]),
    dir,
  );
  await expect(page.getByTestId('photo-count')).toHaveText(`${expected} photos`, { timeout });
  await expect(page.getByTestId('import-progress')).toHaveCount(0, { timeout });
}

/** File names of the photos in the strip, in display order (only rows in view are mounted). */
export async function stripNames(page: Page): Promise<string[]> {
  return page
    .getByTestId('photo-grid')
    .getByRole('option')
    .evaluateAll((cells) => cells.map((c) => c.getAttribute('aria-label') ?? ''));
}
