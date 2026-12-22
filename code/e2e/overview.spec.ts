import { expect, test } from '@playwright/test';
import { clickMenu } from './menu';
import { openAlbum, readProject } from './spreads';

test.setTimeout(120_000);

const order = (file: string): string[] => readProject(file).spreads.map((s) => s.id);

test('album overview: drag to reorder in one undo step, add and delete spreads', async () => {
  const { app, page, file } = await openAlbum([
    ['0', '1'],
    ['2', '3'],
    ['4', '5'],
  ]);
  await clickMenu(app, 'view.overview');
  const items = page.getByTestId('overview-spread');
  await expect(items).toHaveCount(3);

  // Drag spread 1 onto the right half of spread 3: it moves to the end.
  const target = (await items.nth(2).boundingBox())!;
  await items
    .nth(0)
    .dragTo(items.nth(2), { targetPosition: { x: target.width * 0.9, y: target.height / 2 } });
  await expect.poll(() => order(file)).toEqual(['s2', 's3', 's1']);
  await expect(items.nth(2)).toHaveAttribute('data-spread-id', 's1');

  await clickMenu(app, 'edit.undo');
  await expect.poll(() => order(file)).toEqual(['s1', 's2', 's3']);
  await clickMenu(app, 'edit.redo');
  await expect.poll(() => order(file)).toEqual(['s2', 's3', 's1']);

  // Add after the open spread, then delete it again.
  await page.getByTestId('overview-add').click();
  await expect(items).toHaveCount(4);
  await expect.poll(() => readProject(file).spreads.length).toBe(4);
  await page.getByTestId('overview-delete').click();
  await expect(items).toHaveCount(3);
  await expect.poll(() => order(file)).toEqual(['s2', 's3', 's1']);

  // Double-click opens the spread in the editor.
  await items.nth(1).dblclick();
  await expect(page.getByTestId('album-overview')).toHaveCount(0);
  await expect(page.getByTestId('spread-thumb').nth(1)).toHaveAttribute('aria-current', 'true');
  await app.close();
});

test('a saved layout applied to a spread with other photo shapes fills the zone', async () => {
  // Spread 1: landscape, portrait, landscape. Spread 2: landscape, portrait, portrait.
  const { app, page, file } = await openAlbum([
    ['0', '1', '2'],
    ['3', '4', '5'],
  ]);
  await page.getByTestId('template-save').click();
  await expect.poll(() => readProject(file).savedLayouts.length).toBe(1);
  await expect(page.getByTestId('template-item')).toHaveText(/3 photos · Layout 1/);

  await clickMenu(app, 'view.nextSpread');
  const ratios = (i: number): number[] => {
    const t = readProject(file).spreads[i]!.tree!;
    return t.kind === 'split' ? t.ratios : [];
  };
  expect(ratios(1)).not.toEqual(ratios(0));
  await page.getByTestId('template-apply').click();
  await expect.poll(() => ratios(1)).toEqual(ratios(0));

  const spread = readProject(file).spreads[1]!;
  const rects = spread.frames.map((f) => f.rect);
  const edges = [
    Math.min(...rects.map((x) => x.x)),
    Math.min(...rects.map((x) => x.y)),
    Math.max(...rects.map((x) => x.x + x.w)),
    Math.max(...rects.map((x) => x.y + x.h)),
  ];
  // The zone: 574 × 216 mm less a 10 mm margin.
  [10, 10, 564, 206].forEach((v, k) => expect(edges[k]).toBeCloseTo(v, 6));
  await app.close();
});
