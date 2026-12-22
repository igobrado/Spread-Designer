import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { layoutSpread, visibleArea } from '../src/shared/layout';
import type { Project, Spread } from '../src/shared/model';
import { applyCandidate, gridContext, gridPhotos } from '../src/shared/spreadEdit';
import { makePhoto } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu } from './menu';
import { createProjectViaUi, importFolder } from './project';

test.setTimeout(120_000);

const canvas = { w: 574, h: 216 };
const readProject = (file: string): Project => JSON.parse(readFileSync(file, 'utf-8')) as Project;
const spreadIn = (file: string): Spread => readProject(file).spreads[0]!;

/** A project with five photos, the first three on one grid spread, open in the app. */
async function openGridSpread(): Promise<{ app: ElectronApplication; page: Page; file: string }> {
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
  for (const name of ['0', '1', '2']) {
    const photos = gridPhotos(project, 's1', byName(name))!;
    const best = layoutSpread(photos, ctx.zone, { gapMm: ctx.gapMm, gutterZoneMm: ctx.gutterZoneMm })[0]!;
    project = applyCandidate(project, 's1', best);
  }
  writeFileSync(file, JSON.stringify(project));
  await app.evaluate(({ BrowserWindow }, path) => {
    BrowserWindow.getAllWindows()[0]!.webContents.send('project:open-request', path);
  }, file);
  await expect(page.getByTestId('frame')).toHaveCount(3);
  return { app, page, file };
}

async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function dragMouse(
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
async function expectUndoTo(app: ElectronApplication, file: string, before: Spread): Promise<void> {
  await clickMenu(app, 'edit.undo');
  await expect.poll(() => spreadIn(file)).toEqual(before);
}

test('drag from the strip adds a photo; swap; divider; each undoes in one step', async () => {
  const { app, page, file } = await openGridSpread();
  const start = spreadIn(file);

  // E1: drop photo 3 from the strip onto the spread.
  await page
    .getByTestId('photo-grid')
    .getByRole('option', { name: '3.jpg' })
    .dragTo(page.getByTestId('spread'));
  await expect(page.getByTestId('frame')).toHaveCount(4);
  await expect.poll(() => spreadIn(file).frames.length).toBe(4);
  const added = spreadIn(file);
  await expectUndoTo(app, file, start);
  await clickMenu(app, 'edit.redo');
  await expect.poll(() => spreadIn(file)).toEqual(added);

  // E2: drag one photo onto another: they trade places.
  const [a, b] = added.frames;
  const frameA = page.locator(`[data-frame-id="${a!.id}"]`);
  const frameB = page.locator(`[data-frame-id="${b!.id}"]`);
  const aBefore = await centre(frameA);
  const bBefore = await centre(frameB);
  await dragMouse(page, aBefore, bBefore);
  // Photo A now sits nearer where B was than where it was itself.
  const dist = (p: { x: number; y: number }, q: { x: number; y: number }): number =>
    Math.hypot(p.x - q.x, p.y - q.y);
  await expect
    .poll(async () => {
      const now = await centre(frameA);
      return dist(now, bBefore) < dist(now, aBefore);
    })
    .toBe(true);
  await expect.poll(() => spreadIn(file)).not.toEqual(added);
  const swapped = spreadIn(file);
  await expectUndoTo(app, file, added);
  await clickMenu(app, 'edit.redo');
  await expect.poll(() => spreadIn(file)).toEqual(swapped);

  // E3: drag a divider; the whole drag is one undo step.
  const divider = page.getByTestId('divider').first();
  const row = ((await divider.getAttribute('class')) ?? '').includes('divider-row');
  const from = await centre(divider);
  await dragMouse(page, from, row ? { x: from.x + 40, y: from.y } : { x: from.x, y: from.y + 20 });
  await expect.poll(() => JSON.stringify(spreadIn(file).tree)).not.toBe(JSON.stringify(swapped.tree));
  await expectUndoTo(app, file, swapped);
  await app.close();
});

test('pan a photo in its frame, remove it, and undo both', async () => {
  const { app, page, file } = await openGridSpread();
  const start = spreadIn(file);
  const frame = start.frames[0]!;
  const el = page.locator(`[data-frame-id="${frame.id}"]`);

  // E4: double-click to crop, zoom with the slider, then drag the photo.
  await el.dblclick();
  await expect(el).toHaveAttribute('data-cropping', 'true');
  await expect(page.getByTestId('frame-properties')).toBeVisible();
  await page.getByTestId('crop-zoom').fill('2');
  await expect.poll(() => spreadIn(file).frames[0]!.crop.zoom).toBe(2);
  const zoomed = spreadIn(file);
  const c = await centre(el);
  await dragMouse(page, c, { x: c.x + 2000, y: c.y }); // far past the edge: stops at the edge
  // Stops where the photo's left edge meets the frame's left edge.
  const photo = readProject(file).photos.find((p) => p.id === frame.photoId)!;
  const half = visibleArea(photo, frame.rect.w / frame.rect.h, { zoom: 2, cx: 0.5, cy: 0.5 }).w / 2;
  await expect.poll(() => spreadIn(file).frames[0]!.crop.cx).toBeCloseTo(half, 6);
  await expectUndoTo(app, file, zoomed);
  await expectUndoTo(app, file, start);

  // Remove from the spread; the others close the gap.
  await page.keyboard.press('Escape');
  await el.click();
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('frame')).toHaveCount(2);
  await expectUndoTo(app, file, start);
  await expect(page.getByTestId('frame')).toHaveCount(3);
  await app.close();
});

test('layout variants cycle for the open spread only', async () => {
  const { app, page, file } = await openGridSpread();
  const start = spreadIn(file);
  await clickMenu(app, 'layout.nextVariant');
  await expect(page.getByTestId('editor-notice')).toHaveText(/Layout 2 of \d+/);
  await expect.poll(() => JSON.stringify(spreadIn(file).tree)).not.toBe(JSON.stringify(start.tree));
  await clickMenu(app, 'layout.prevVariant');
  await expect(page.getByTestId('editor-notice')).toHaveText(/Layout 1 of \d+/);
  await expect.poll(() => spreadIn(file).tree).toEqual(start.tree);
  await app.close();
});
