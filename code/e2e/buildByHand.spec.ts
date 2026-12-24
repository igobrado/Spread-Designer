import { join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { expect, test } from '@playwright/test';
import { makePhoto } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu, stubOpenDialog } from './menu';
import { createProjectViaUi } from './project';
import { openAlbum, readProject } from './spreads';

test.setTimeout(90_000);

test('photos are imported one at a time, and a folder is a separate choice', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sd-one-'));
  for (const [i, color] of ['#c94', '#7ab', '#a6c'].entries())
    await makePhoto(join(dir, `${i}.jpg`), {
      width: 900,
      height: 600,
      color,
      takenAt: `2026:06:20 12:00:0${i}`,
    });
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await createProjectViaUi(app, page);
  const asked = () => app.evaluate(() => (globalThis as unknown as { __asked?: string[] }).__asked);
  /** The next dialog answers with `path`, and its options are remembered. */
  const answer = async (path: string): Promise<void> => {
    await stubOpenDialog(app, path);
    await app.evaluate(({ dialog }) => {
      const open = dialog.showOpenDialog as (...args: unknown[]) => Promise<Electron.OpenDialogReturnValue>;
      dialog.showOpenDialog = ((...args: unknown[]) => {
        const options = args[args.length - 1] as Electron.OpenDialogOptions;
        (globalThis as unknown as { __asked?: string[] }).__asked = options.properties ?? [];
        return open(...args);
      }) as typeof dialog.showOpenDialog;
    });
  };
  const count = page.getByTestId('photo-count');

  await answer(join(dir, '0.jpg'));
  await page.getByRole('button', { name: 'Import Photos', exact: true }).click();
  await expect(count).toHaveText('1 photos');
  expect(await asked()).toEqual(['openFile', 'multiSelections']);

  await answer(join(dir, '1.jpg'));
  await clickMenu(app, 'file.import');
  await expect(count).toHaveText('2 photos');

  await answer(dir);
  await page.getByRole('button', { name: 'Import Folder', exact: true }).click();
  await expect(count).toHaveText('3 photos'); // the two already there are not added again
  expect(await asked()).toEqual(['openDirectory', 'multiSelections']);
  await app.close();
});

test('without spreads a dropped photo starts one; dropped on Add Spread it gets another', async () => {
  const { app, page, file } = await openAlbum([]);
  const spreads = () =>
    readProject(file).spreads.map((s) =>
      s.frames.map(
        (f) =>
          readProject(file)
            .photos.find((p) => p.id === f.photoId)!
            .path.match(/(\d)\.jpg$/)![1],
      ),
    );
  const photo = (n: number) => page.getByTestId('photo-grid').getByRole('option', { name: `${n}.jpg` });

  await photo(2).dragTo(page.getByTestId('empty-album'));
  await expect(page.getByTestId('frame')).toHaveCount(1);
  await expect.poll(spreads).toEqual([['2']]);

  await photo(4).dragTo(page.getByTestId('strip-add'));
  await expect.poll(spreads).toEqual([['2'], ['4']]);
  await expect(page.getByTestId('spread-position')).toHaveText('Spread 2 of 2');
  await clickMenu(app, 'edit.undo');
  await expect.poll(spreads).toEqual([['2']]);
  await clickMenu(app, 'edit.undo');
  await expect.poll(spreads).toEqual([]);

  // An empty spread by hand, then a photo on it, then that photo moved to a new spread.
  await page.getByTestId('empty-add-spread').click();
  await expect.poll(spreads).toEqual([[]]);
  await photo(0).dragTo(page.getByTestId('spread'));
  await expect.poll(spreads).toEqual([['0']]);
  await photo(1).dragTo(page.getByTestId('spread'));
  await expect.poll(() => spreads()[0]?.length).toBe(2);
  await page
    .getByTestId('photo-group')
    .getByRole('button', { name: '1.jpg' })
    .dragTo(page.getByTestId('strip-add'));
  await expect.poll(spreads).toEqual([['0'], ['1']]);
  await app.close();
});
