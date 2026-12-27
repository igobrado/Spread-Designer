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

test('a saved layout applied to a spread with other photo shapes does not crop them', async () => {
  // Spread 1: landscape, portrait, landscape. Spread 2: landscape, portrait, portrait.
  const { app, page, file } = await openAlbum([
    ['0', '1', '2'],
    ['3', '4', '5'],
  ]);
  await page.getByTestId('layouts-toggle').click();
  await page.getByTestId('template-save').click();
  await expect.poll(() => readProject(file).savedLayouts.length).toBe(1);
  await expect(page.getByTestId('template-apply')).toHaveAttribute('title', '3 photos · Layout 1');

  await clickMenu(app, 'view.nextSpread');
  type Tree = ReturnType<typeof readProject>['spreads'][number]['tree'];
  const shape = (t: Tree): unknown => (t?.kind === 'split' ? [t.dir, t.children.map(shape)] : 'cell');
  const shapeOf = (i: number): unknown => shape(readProject(file).spreads[i]!.tree);
  await page.getByTestId('template-apply').click();
  await expect.poll(() => shapeOf(1)).toEqual(shapeOf(0));

  const saved = readProject(file);
  for (const { photoId, rect } of saved.spreads[1]!.frames) {
    const photo = saved.photos.find((p) => p.id === photoId)!;
    expect(rect.w / rect.h).toBeCloseTo(photo.widthPx / photo.heightPx, 6);
  }
  await app.close();
});

test('a spread with a photo that prints too coarsely is marked in the overview and the strip', async () => {
  const { app, page } = await openAlbum([['0'], ['1']], {
    edit: (project) => ({
      ...project,
      photos: project.photos.map((p) =>
        p.path.endsWith('1.jpg') ? { ...p, widthPx: 400, heightPx: 600 } : p,
      ),
    }),
  });
  await expect(page.getByTestId('spread-low-dpi')).toHaveCount(1);
  await page.getByTestId('module-review').click();
  const low = page.getByTestId('overview-spread').nth(1).getByTestId('overview-low-dpi');
  await expect(low).toHaveText(/^\d+ PPI$/);
  await expect(page.getByTestId('overview-low-dpi')).toHaveCount(1);
  await app.close();
});
