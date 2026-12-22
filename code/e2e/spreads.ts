import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { layoutSpread } from '../src/shared/layout';
import type { Project, Spread } from '../src/shared/model';
import { applyCandidate, gridContext, gridPhotos } from '../src/shared/spreadEdit';
import { makePhoto } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu } from './menu';
import { createProjectViaUi, importFolder } from './project';

export const canvas = { w: 574, h: 216 };
export const readProject = (file: string): Project => JSON.parse(readFileSync(file, 'utf-8')) as Project;
export const spreadIn = (file: string): Spread => readProject(file).spreads[0]!;

/** A project with five photos (0–4.jpg), `onSpread` of them on one grid spread, open in the app. */
export async function openGridSpread(
  onSpread: readonly string[] = ['0', '1', '2'],
): Promise<{ app: ElectronApplication; page: Page; file: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'sd-grid-'));
  const colors = ['#c94', '#7ab', '#a6c', '#5a7', '#d77'];
  await Promise.all(
    colors.map((color, i) =>
      makePhoto(join(dir, `${i}.jpg`), {
        width: i === 1 ? 2000 : 3000,
        height: i === 1 ? 3000 : 2000,
        color,
        takenAt: `2026:06:20 12:00:0${i}`,
      }),
    ),
  );
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Grid');
  await importFolder(page, dir, colors.length);
  await expect.poll(() => readProject(file).photos.length).toBe(colors.length);

  let project = readProject(file);
  project = { ...project, spreads: [{ id: 's1', mode: 'grid', frames: [], texts: [] }] };
  const ctx = gridContext(project, canvas);
  const byName = (n: string): string => project.photos.find((p) => p.path.endsWith(`${n}.jpg`))!.id;
  for (const name of onSpread) {
    const photos = gridPhotos(project, 's1', byName(name))!;
    const best = layoutSpread(photos, ctx.zone, { gapMm: ctx.gapMm, gutterZoneMm: ctx.gutterZoneMm })[0]!;
    project = applyCandidate(project, 's1', best);
  }
  writeFileSync(file, JSON.stringify(project));
  await app.evaluate(({ BrowserWindow }, path) => {
    BrowserWindow.getAllWindows()[0]!.webContents.send('project:open-request', path);
  }, file);
  await expect(page.getByTestId('frame')).toHaveCount(onSpread.length);
  return { app, page, file };
}

export async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function dragMouse(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

/** Undo in the menu brings the saved spread back to `before`. */
export async function expectUndoTo(app: ElectronApplication, file: string, before: Spread): Promise<void> {
  await clickMenu(app, 'edit.undo');
  await expect.poll(() => spreadIn(file)).toEqual(before);
}
