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

/** Photos 0–5.jpg in capture order; 1, 4 and 5 are portrait. */
const PORTRAIT = new Set([1, 4, 5]);
const COLORS = ['#c94', '#7ab', '#a6c', '#5a7', '#d77', '#68c'];

/**
 * A project with six photos (0–5.jpg) and one grid spread per group in `spreads`, each laid out
 * by the engine, open in the app at the first spread.
 */
export async function openAlbum(
  spreads: readonly (readonly string[])[],
  options: {
    /** Runs after the photos are written and before import, e.g. to replace one. */
    prepare?: (dir: string) => Promise<void>;
    /** Changes the project before it is opened. */
    edit?: (project: Project) => Project;
  } = {},
): Promise<{ app: ElectronApplication; page: Page; file: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'sd-grid-'));
  await Promise.all(
    COLORS.map((color, i) =>
      makePhoto(join(dir, `${i}.jpg`), {
        width: PORTRAIT.has(i) ? 2000 : 3000,
        height: PORTRAIT.has(i) ? 3000 : 2000,
        color,
        takenAt: `2026:06:20 12:00:0${i}`,
      }),
    ),
  );
  await options.prepare?.(dir);
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Grid');
  await importFolder(page, dir, COLORS.length);
  await expect.poll(() => readProject(file).photos.length).toBe(COLORS.length);

  let project = readProject(file);
  project = {
    ...project,
    spreads: spreads.map((_, i) => ({ id: `s${i + 1}`, mode: 'grid', frames: [], texts: [] })),
  };
  const byName = (n: string): string => project.photos.find((p) => p.path.endsWith(`${n}.jpg`))!.id;
  spreads.forEach((names, i) => {
    const ctx = gridContext(project, canvas, `s${i + 1}`);
    for (const name of names) {
      const photos = gridPhotos(project, `s${i + 1}`, byName(name))!;
      const best = layoutSpread(photos, ctx.zone, { gapMm: ctx.gapMm, gutterZoneMm: ctx.gutterZoneMm })[0]!;
      project = applyCandidate(project, `s${i + 1}`, best);
    }
  });
  if (options.edit) project = options.edit(project);
  writeFileSync(file, JSON.stringify(project));
  await app.evaluate(({ BrowserWindow }, path) => {
    BrowserWindow.getAllWindows()[0]!.webContents.send('project:open-request', path);
  }, file);
  await expect(page.getByTestId('spread-thumb')).toHaveCount(spreads.length);
  await expect(page.getByTestId('frame')).toHaveCount(spreads[0]?.length ?? 0);
  return { app, page, file };
}

/** A project with six photos (0–5.jpg), `onSpread` of them on one grid spread, open in the app. */
export function openGridSpread(
  onSpread: readonly string[] = ['0', '1', '2'],
): Promise<{ app: ElectronApplication; page: Page; file: string }> {
  return openAlbum([onSpread]);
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
