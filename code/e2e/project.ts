import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ElectronApplication, Page } from '@playwright/test';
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
