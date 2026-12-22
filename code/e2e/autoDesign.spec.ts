import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Project } from '../src/shared/model';
import { makePhotoFolder } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu } from './menu';
import { createProjectViaUi, importFolder } from './project';

test.setTimeout(120_000);

const readProject = (file: string): Project => JSON.parse(readFileSync(file, 'utf-8')) as Project;

test('import, then auto-design the album in capture order inside the margin', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sd-auto-'));
  await makePhotoFolder(dir, 30);

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Auto');
  await importFolder(page, dir, 30);

  await clickMenu(app, 'album.autoDesign');
  const dialog = page.getByRole('dialog', { name: 'Auto Design Album' });
  // Soft book takes 12–60 spreads; 30 photos at 1–6 per spread suggest the minimum.
  await expect(dialog.getByTestId('auto-design-hint')).toHaveText(
    'This product takes 12–60 spreads · 30 photos',
  );
  await expect(dialog.getByLabel('Spreads')).toHaveValue('12');
  await dialog.getByLabel('Min photos per spread').fill('2');
  await dialog.getByLabel('Max photos per spread').fill('4');
  await dialog.getByRole('button', { name: 'Design Album' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('spreads-summary')).toHaveText('12 spreads');
  await expect(page.getByTestId('album-warnings')).toHaveCount(0);

  await expect.poll(() => readProject(file).spreads.length).toBe(12);
  const saved = readProject(file);
  const byId = new Map(saved.photos.map((p) => [p.id, p.path]));
  const order = saved.spreads.flatMap((s) => s.frames.map((f) => byId.get(f.photoId!)!.split(/[\\/]/).pop()));
  expect(order).toEqual(Array.from({ length: 30 }, (_, i) => `${String(i).padStart(4, '0')}.jpg`));
  for (const f of saved.spreads.flatMap((s) => s.frames)) {
    expect(f.rect.x).toBeGreaterThanOrEqual(10 - 1e-6);
    expect(f.rect.y).toBeGreaterThanOrEqual(10 - 1e-6);
    expect(f.rect.x + f.rect.w).toBeLessThanOrEqual(574 - 10 + 1e-6);
    expect(f.rect.y + f.rect.h).toBeLessThanOrEqual(216 - 10 + 1e-6);
  }
  expect(saved.settings.photosPerSpread).toEqual({ min: 2, max: 4 });

  // Too few photos for the product at 4–8 per spread: the album is made and the user is warned.
  await clickMenu(app, 'album.autoDesign');
  await expect(dialog.getByText('This replaces the current spreads: 12')).toBeVisible();
  await dialog.getByLabel('Min photos per spread').fill('4');
  await dialog.getByLabel('Max photos per spread').fill('8');
  await dialog.getByRole('button', { name: 'Design Album' }).click();
  await expect(page.getByTestId('album-warnings')).toContainText('fewer than this product needs (12)');
  await app.close();
});
