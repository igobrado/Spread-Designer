import { expect, test, type Page } from '@playwright/test';
import { visibleArea } from '../src/shared/layout';
import { clickMenu } from './menu';
import { centre, dragMouse, expectUndoTo, openAlbum, openGridSpread, readProject, spreadIn } from './spreads';

test.setTimeout(120_000);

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

  // A few layouts are drawn beside the spread number; a click applies one as a single undo step.
  const quick = page.getByTestId('layout-quick');
  await expect(quick).toHaveCount(5);
  await expect(quick.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('layouts-toggle')).toHaveText(/^1 of \d+$/);
  await quick.nth(1).click();
  await expect(page.getByTestId('layouts-toggle')).toHaveText(/^2 of \d+$/);
  await expectUndoTo(app, file, start);

  // All of them are in the right panel, in place of the inspector.
  const variants = page.getByTestId('layout-variant');
  await expect(variants).toHaveCount(0); // hidden until asked for
  await page.getByTestId('layouts-toggle').click();
  await expect(variants.nth(2)).toBeVisible();
  await variants.nth(2).click();
  await expect(variants.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => JSON.stringify(spreadIn(file).tree)).not.toBe(JSON.stringify(start.tree));
  await expectUndoTo(app, file, start);
  await app.close();
});

test('the layouts panel: some photos to the page edge, all of them, and closed', async () => {
  const { app, page, file } = await openGridSpread();
  const start = spreadIn(file);
  await page.getByTestId('layouts-toggle').click();
  await expect(page.getByTestId('layouts-status')).toHaveText(/^\d+ layouts$/);
  await expect(page.getByTestId('panel-inspector')).toHaveCount(0);
  await expect(page.getByTestId('layouts-in-order')).toBeVisible();
  await expect(page.getByTestId('layouts-rearranged')).toBeVisible();

  const height = Number(await page.getByTestId('spread').evaluate((el) => (el as HTMLElement).offsetHeight));
  const full = () =>
    spreadIn(file).frames.filter((f) => f.rect.y < 0.01 && f.rect.y + f.rect.h > height - 0.01).length;
  const some = page.locator('[data-testid="layout-variant"][data-edge="some"]').first();
  await some.click();
  await expect(some).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => typeof spreadIn(file).toEdge).toBe('string');
  expect(full()).toBeLessThan(spreadIn(file).frames.length);
  await expectUndoTo(app, file, start);

  const all = page.locator('[data-testid="layout-variant"][data-edge="all"]').first();
  await all.click();
  await expect.poll(() => spreadIn(file).toEdge).toBe(true);
  // Done brings the inspector back; without the panel the arrows still step through the layouts.
  await page.getByTestId('layouts-done').click();
  await expect(page.getByTestId('page-to-edge')).toBeChecked();
  await expectUndoTo(app, file, start);
  await expect(page.getByTestId('layout-variant')).toHaveCount(0);
  await page.getByTestId('layout-next').click();
  await expect(page.getByTestId('editor-notice')).toHaveText(/Layout 2 of \d+/);
  await expectUndoTo(app, file, start);
  await app.close();
});

test('the inspector crops the selected photo and removes it', async () => {
  const { app, page, file } = await openGridSpread();
  const start = spreadIn(file);
  await page.locator(`[data-frame-id="${start.frames[0]!.id}"]`).click();
  const stage = page.getByTestId('crop-stage');
  await expect(stage).toBeVisible();
  const cropNow = () => spreadIn(file).frames[0]!.crop;

  // Zoom, then drag the photo in the panel: the drag is one undo step.
  await page.getByTestId('crop-zoom').fill('2');
  await expect.poll(() => cropNow().zoom).toBe(2);
  const zoomed = spreadIn(file);
  const c = await centre(stage);
  await dragMouse(page, c, { x: c.x + 30, y: c.y });
  await expect.poll(() => cropNow().cx).toBeLessThan(0.5);
  await expectUndoTo(app, file, zoomed);

  // Scrolling over the photo zooms it; the reset button shows the whole photo again.
  await page.mouse.move(c.x, c.y);
  await page.mouse.wheel(0, -200);
  await expect.poll(() => cropNow().zoom).toBeGreaterThan(2);
  await page.getByTestId('crop-reset').click();
  await expect.poll(() => spreadIn(file)).toEqual(start);

  await page.getByTestId('frame-remove').click();
  await expect(page.getByTestId('frame')).toHaveCount(2);
  await expectUndoTo(app, file, start);
  await app.close();
});

test('photos move between spreads in the strip and on the canvas, in one undo step', async () => {
  const { app, page, file } = await openAlbum([['0'], ['1', '2'], ['3']]);
  const project = readProject(file);
  const nameOf = new Map(project.photos.map((p) => [p.id, p.path.split(/[\\/]/).pop()!]));
  const names = (): string[][] =>
    readProject(file).spreads.map((s) => s.frames.map((f) => nameOf.get(f.photoId!)!).sort());
  const before = names();

  // Strip: drop photo 1 on spread 3's group; spread 3 opens with the photo selected.
  await page
    .getByTestId('strip-photo')
    .and(page.getByLabel('1.jpg'))
    .dragTo(page.getByTestId('photo-group').nth(2));
  await expect.poll(names).toEqual([['0.jpg'], ['2.jpg'], ['1.jpg', '3.jpg']]);
  await expect(page.getByTestId('spread-position')).toContainText('Spread 3');
  await expect(page.getByTestId('frame-properties')).toContainText('1.jpg');
  await clickMenu(app, 'edit.undo');
  await expect.poll(names).toEqual(before);

  // A click on a used photo in the browser goes to its spread.
  await page.getByTestId('photo-grid').getByRole('option', { name: '2.jpg' }).click();
  await expect(page.getByTestId('spread-position')).toContainText('Spread 2');

  // Canvas: drag the photo onto the spread beside the open one, as far as it is in view.
  const frame = page.getByTestId('frame').and(page.locator('[data-selected]'));
  const host = (await page.getByTestId('spread-host').boundingBox())!;
  await dragMouse(page, await centre(frame), { x: host.x + host.width - 12, y: host.y + host.height / 2 });
  await expect.poll(names).toEqual([['0.jpg'], ['1.jpg'], ['2.jpg', '3.jpg']]);

  // A click on a neighbour opens it.
  await page
    .getByTestId('spread-peek')
    .and(page.getByLabel('Spread 2'))
    .click({
      position: { x: (await peekWidth(page)) - 8, y: 60 },
    });
  await expect(page.getByTestId('spread-position')).toContainText('Spread 2');
  await app.close();
});

test('the layouts panel stays open while going through the spreads', async () => {
  const { app, page } = await openAlbum([
    ['0', '1'],
    ['2', '3', '4'],
  ]);
  await page.getByTestId('layouts-toggle').click();
  const status = page.getByTestId('layouts-status');
  const first = await status.textContent();
  await page.getByTestId('spread-thumb').nth(1).click();
  await expect(page.getByTestId('spread-position')).toHaveText('Spread 2 of 2');
  await expect(status).not.toHaveText(first!);
  await expect(page.getByTestId('layout-variant').first()).toBeVisible();
  await page.getByTestId('layouts-done').click();
  await expect(page.getByTestId('panel-layouts')).toHaveCount(0);
  await expect(page.getByTestId('panel-inspector')).toBeVisible();
  await app.close();
});

/** Width on screen of a neighbour spread; its inner edge is the part in view. */
async function peekWidth(page: Page): Promise<number> {
  return (await page.getByTestId('spread-peek').first().boundingBox())!.width;
}
