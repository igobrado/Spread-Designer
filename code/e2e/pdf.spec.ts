import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { makeTexturedPhoto } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu, stubOpenDialog } from './menu';
import { createProjectViaUi, importFolder } from './project';
import { openAlbum } from './spreads';

test.setTimeout(420_000);

const mm = (pt: number): number => (pt / 72) * 25.4;

async function pageSizesMm(file: string): Promise<[number, number][]> {
  const doc = await PDFDocument.load(readFileSync(file));
  return doc.getPages().map((p) => [mm(p.getWidth()), mm(p.getHeight())]);
}

test('the lab PDF has a page per spread at the spread’s real size in mm (±0.1)', async () => {
  const out = mkdtempSync(join(tmpdir(), 'sd-pdf-out-'));
  const { app, page } = await openAlbum([['0', '2'], ['1'], ['3', '4', '5']]);
  await clickMenu(app, 'file.export');
  const dialog = page.getByRole('dialog', { name: 'Export for Lab' });
  await dialog.getByRole('radio', { name: 'PDF for the lab' }).check();
  await expect(dialog.getByRole('radio', { name: 'One per page' })).toBeDisabled();
  await expect(dialog.getByTestId('export-size')).toHaveText('6780 × 2551 px per spread at 300 DPI, sRGB.');
  await stubOpenDialog(app, out);
  await dialog.getByRole('button', { name: 'Export…' }).click();
  await expect(page.getByTestId('export-progress')).toHaveText('Exported 3 of 3 spreads', {
    timeout: 120_000,
  });

  // Only the PDF: the spreads' JPEGs were temporary.
  expect(readdirSync(out)).toEqual(['Grid.pdf']);
  const sizes = await pageSizesMm(join(out, 'Grid.pdf'));
  expect(sizes).toHaveLength(3);
  for (const [w, h] of sizes) {
    expect(Math.abs(w - 574)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(h - 216)).toBeLessThanOrEqual(0.1);
  }
  await app.close();
});

test('the client PDF of a 40-spread Soft book 30×20 is under 50 MB', async () => {
  const photos = mkdtempSync(join(tmpdir(), 'sd-pdf-photos-'));
  const out = mkdtempSync(join(tmpdir(), 'sd-pdf-out-'));
  // Detailed photos, so the size is close to a real album's rather than a flat colour's.
  for (let i = 0; i < 60; i += 10) {
    await Promise.all(
      Array.from({ length: 10 }, (_, j) => {
        const n = i + j;
        const portrait = n % 4 === 1;
        return makeTexturedPhoto(join(photos, `${String(n).padStart(4, '0')}.jpg`), {
          width: portrait ? 4000 : 6000,
          height: portrait ? 6000 : 4000,
          takenAt: `2026:06:20 ${String(12 + Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}:00`,
        });
      }),
    );
  }

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await createProjectViaUi(app, page, 'Ana & Marko');
  await importFolder(page, photos, 60, 180_000);
  await clickMenu(app, 'album.autoDesign');
  const design = page.getByRole('dialog', { name: 'Auto Design Album' });
  await design.getByLabel('Spreads').fill('40');
  await design.getByLabel('Min photos per spread').fill('1');
  await design.getByLabel('Max photos per spread').fill('2');
  await design.getByRole('button', { name: 'Design Album' }).click();
  await expect(page.getByTestId('spreads-summary')).toHaveText('40 spreads');

  await clickMenu(app, 'file.export');
  const dialog = page.getByRole('dialog', { name: 'Export for Lab' });
  await dialog.getByRole('radio', { name: 'PDF for the client (150 DPI)' }).check();
  await expect(dialog.getByTestId('export-size')).toHaveText('3390 × 1276 px per spread at 150 DPI, sRGB.');
  await stubOpenDialog(app, out);
  await dialog.getByRole('button', { name: 'Export…' }).click();
  await expect(page.getByTestId('export-progress')).toHaveText('Exported 40 of 40 spreads', {
    timeout: 300_000,
  });

  const file = join(out, 'Ana & Marko_preview.pdf');
  expect(readdirSync(out)).toEqual(['Ana & Marko_preview.pdf']);
  const bytes = statSync(file).size;
  expect(bytes, `${(bytes / 1024 / 1024).toFixed(1)} MB`).toBeLessThan(50 * 1024 * 1024);
  const sizes = await pageSizesMm(file);
  expect(sizes).toHaveLength(40);
  expect(Math.abs(sizes[0]![0] - 574)).toBeLessThanOrEqual(0.1);
  await app.close();
});
