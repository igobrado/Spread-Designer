import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Project } from '../src/shared/model';
import { launchApp } from './launch';
import { createProjectViaUi, importFolder } from './project';

test.setTimeout(120_000);

test('faces are detected in the background after import and saved with the project', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sd-faces-'));
  cpSync(resolve(__dirname, '../tests/fixtures/faces'), dir, { recursive: true });

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Faces');
  await importFolder(page, dir, 11);

  const facesByName = (): Record<string, number> => {
    const saved = JSON.parse(readFileSync(file, 'utf-8')) as Project;
    return Object.fromEntries(saved.photos.map((p) => [p.path.split(/[\\/]/).pop(), p.faces.length]));
  };
  await expect.poll(() => facesByName()['apollo-13.jpg'], { timeout: 60_000 }).toBe(3);
  await expect
    .poll(() => Object.values(facesByName()).reduce((a, b) => a + b, 0), { timeout: 30_000 })
    .toBeGreaterThanOrEqual(25);
  expect(facesByName()['earth.jpg']).toBe(0);
  expect(facesByName()['launch.jpg']).toBe(0);
  await app.close();
});
