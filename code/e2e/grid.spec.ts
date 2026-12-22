import { expect, test } from '@playwright/test';
import { visibleArea } from '../src/shared/layout';
import { clickMenu } from './menu';
import { centre, dragMouse, expectUndoTo, openGridSpread, readProject, spreadIn } from './spreads';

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

  // The inspector draws the layouts; a click applies one as a single undo step.
  const variants = page.getByTestId('layout-variant');
  await expect(variants.nth(2)).toBeVisible();
  await variants.nth(2).click();
  await expect(variants.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => JSON.stringify(spreadIn(file).tree)).not.toBe(JSON.stringify(start.tree));
  await expectUndoTo(app, file, start);
  await app.close();
});

test('the bar over a selected photo removes it', async () => {
  const { app, page, file } = await openGridSpread();
  const start = spreadIn(file);
  await page.locator(`[data-frame-id="${start.frames[0]!.id}"]`).click();
  await expect(page.getByTestId('frame-bar')).toBeVisible();
  await page.getByTestId('frame-bar-remove').click();
  await expect(page.getByTestId('frame')).toHaveCount(2);
  await expectUndoTo(app, file, start);
  await app.close();
});
