import { existsSync, readFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from './launch';
import { clickMenu, stubOpenDialog, stubSaveDialog } from './menu';

test('new project → save → open in a fresh app', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'sd-proj-')), 'Ana & Marko.sdalbum');

  // Create
  let app = await launchApp();
  let page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await page.getByRole('button', { name: 'New Project…' }).click();

  const dialog = page.getByRole('dialog', { name: 'New Project' });
  await dialog.getByRole('button', { name: 'Create…' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter an album name.');

  await dialog.getByLabel('Album name').fill('Ana & Marko');
  await dialog.getByLabel('Client').fill('Ana Horvat');
  await dialog.getByLabel('Product').selectOption({ label: 'Soft book' });
  await dialog.getByLabel('Format (cm)').selectOption({ label: '30x20 — 574 × 216 mm' });
  await expect(dialog.getByTestId('spread-range')).toHaveText('12–60');

  await stubSaveDialog(app, file);
  await dialog.getByRole('button', { name: 'Create…' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('project-name')).toHaveText('Ana & Marko');
  await expect(page).toHaveTitle('Ana & Marko — Spread Designer');

  const saved = JSON.parse(readFileSync(file, 'utf-8')) as Record<string, unknown>;
  expect(saved).toMatchObject({
    schemaVersion: 1,
    name: 'Ana & Marko',
    client: 'Ana Horvat',
    lab: { profileId: 'fravero-prophoto', productId: 'soft-book', formatId: '30x20' },
    settings: { marginMm: 10, safeZoneMm: 8, gutterZoneMm: 10 },
  });
  expect(existsSync(`${file}.tmp`)).toBe(false);
  await app.close();

  // Reopen in a new app instance
  app = await launchApp();
  page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await stubOpenDialog(app, file);
  await clickMenu(app, 'file.open');
  await expect(page.getByTestId('project-name')).toHaveText('Ana & Marko');
  await expect(page.getByTestId('save-status')).toContainText('Saved');

  // Open Recent lists the project
  const recent = await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()
      ?.items.find((i) => i.label === 'File')
      ?.submenu?.items.find((i) => i.label === 'Open Recent')
      ?.submenu?.items.map((i) => i.label),
  );
  expect(recent).toContain(file);
  await app.close();
});

test('saving to a path the user never chose is refused', async () => {
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const target = join(mkdtempSync(join(tmpdir(), 'sd-evil-')), 'x.sdalbum');
  const error = await page.evaluate(
    (path) =>
      (
        globalThis as unknown as { api: { project: { save(p: string, x: unknown): Promise<void> } } }
      ).api.project
        .save(path, { schemaVersion: 1 })
        .then(
          () => 'saved',
          (e: Error) => e.message,
        ),
    target,
  );
  expect(error).toContain('only allowed');
  expect(existsSync(target)).toBe(false);
  await app.close();
});
