import { expect, test, type Page } from '@playwright/test';
import { centre, dragMouse, expectUndoTo, openGridSpread, spreadIn } from './spreads';

test.setTimeout(120_000);

const zoomOf = async (page: Page): Promise<number> =>
  Number(await page.getByTestId('spread-stage').getAttribute('data-zoom'));

/** Drags the frame so its rectangle would move by (dx, dy) mm before snapping. */
async function moveFrameBy(page: Page, frameId: string, dx: number, dy: number): Promise<void> {
  const zoom = await zoomOf(page);
  const from = await centre(page.locator(`[data-frame-id="${frameId}"]`));
  await dragMouse(page, from, { x: from.x + dx * zoom, y: from.y + dy * zoom });
}

test('free mode keeps every frame; grid mode lays the spread out again', async () => {
  const { app, page, file } = await openGridSpread();
  const grid = spreadIn(file);
  await page.getByTestId('mode-free').click();
  await expect.poll(() => spreadIn(file).mode).toBe('free');
  expect(spreadIn(file).frames).toEqual(grid.frames);
  expect(spreadIn(file).tree).toBeUndefined();
  await expect(page.getByTestId('divider')).toHaveCount(0);

  await page.getByTestId('mode-grid').click();
  await expect.poll(() => spreadIn(file).mode).toBe('grid');
  expect(spreadIn(file).tree).toBeDefined();
  expect(
    spreadIn(file)
      .frames.map((f) => f.photoId)
      .sort(),
  ).toEqual(grid.frames.map((f) => f.photoId).sort());
  await app.close();
});

test('a frame snaps to the safe zone within 2 mm, and not beyond', async () => {
  const { app, page, file } = await openGridSpread(['0']);
  await page.getByTestId('mode-free').click();
  await expect.poll(() => spreadIn(file).mode).toBe('free');
  const id = spreadIn(file).frames[0]!.id;

  // Make it small first, so only its left edge is near a guide.
  await page.locator(`[data-frame-id="${id}"]`).click();
  const handle = page.locator('[data-handle="se"]');
  const h = await centre(handle);
  const zoom = await zoomOf(page);
  await page.keyboard.down('Alt'); // no snapping while resizing
  await dragMouse(page, h, { x: h.x - 400 * zoom, y: h.y - 100 * zoom });
  await page.keyboard.up('Alt');
  await expect.poll(() => spreadIn(file).frames[0]!.rect.w).toBeLessThan(200);
  const small = spreadIn(file).frames[0]!.rect;

  // Left edge 1.5 mm right of the safe zone (297 mm, the first spread's right page): snaps onto it.
  await moveFrameBy(page, id, 297 + 1.5 - small.x, 60 - small.y);
  await expect.poll(() => spreadIn(file).frames[0]!.rect.x).toBeCloseTo(297, 6);
  await expect(page.getByTestId('snap-line')).toHaveCount(0); // drawn only while dragging

  // Left edge 2.6 mm right of it (coming from further away): stays where it was dropped.
  await moveFrameBy(page, id, 50, 0);
  await expect.poll(() => spreadIn(file).frames[0]!.rect.x).toBeCloseTo(347, 1);
  const before = spreadIn(file);
  await moveFrameBy(page, id, -47.4, 0);
  await expect.poll(() => spreadIn(file).frames[0]!.rect.x).toBeCloseTo(299.6, 1);

  // One move is one undo step.
  await expectUndoTo(app, file, before);
  await app.close();
});

test('a locked frame can be neither moved nor removed; layers change the stacking', async () => {
  const { app, page, file } = await openGridSpread(['0', '1']);
  await page.getByTestId('mode-free').click();
  await expect.poll(() => spreadIn(file).mode).toBe('free');
  const [a, b] = spreadIn(file).frames;

  await page.locator(`[data-frame-id="${a!.id}"]`).click();
  await page.getByTestId('frame-lock').check();
  await expect.poll(() => spreadIn(file).frames[0]!.locked).toBe(true);
  await expect(page.getByTestId('frame-locked')).toHaveCount(1);
  await expect(page.getByTestId('resize-handle')).toHaveCount(0);
  const locked = spreadIn(file);

  await moveFrameBy(page, a!.id, 30, 20);
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('frame-remove')).toBeDisabled();
  await page.waitForTimeout(2500); // past the autosave delay: nothing changed
  expect(spreadIn(file)).toEqual(locked);
  await expect(page.getByTestId('frame')).toHaveCount(2);

  // Layers: send b back below a.
  await page.locator(`[data-frame-id="${b!.id}"]`).click();
  await page.getByTestId('frame-backward').click();
  await expect
    .poll(() => {
      const frames = spreadIn(file).frames;
      return frames.find((f) => f.id === b!.id)!.z! < frames.find((f) => f.id === a!.id)!.z!;
    })
    .toBe(true);
  const order = await page
    .getByTestId('frame')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-frame-id')));
  expect(order).toEqual([b!.id, a!.id]);
  await app.close();
});
