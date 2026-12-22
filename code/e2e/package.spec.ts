import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test, type ElectronApplication } from '@playwright/test';
import { launchApp } from './launch';
import { clickMenu, stubSaveDialog } from './menu';
import { openAlbum, readProject } from './spreads';

test.setTimeout(180_000);

const sha = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

/** Answers the next open dialogs with these paths, in order. */
async function stubOpenDialogs(app: ElectronApplication, paths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, queue) => {
    dialog.showOpenDialog = (() => {
      const next = queue.shift();
      return Promise.resolve({ canceled: !next, filePaths: next ? [next] : [] });
    }) as typeof dialog.showOpenDialog;
  }, paths);
}

test('a package opens on another computer without relinking, with byte-identical originals', async () => {
  const zip = join(mkdtempSync(join(tmpdir(), 'sd-pkg-')), 'Grid.zip');
  const { app, page, file } = await openAlbum([
    ['0', '2'],
    ['1', '3', '4'],
  ]);
  const original = readProject(file);
  const hashes = new Map(original.photos.map((p) => [p.quickHash, sha(p.path)]));

  await stubSaveDialog(app, zip);
  await clickMenu(app, 'file.exportPackage');
  await expect(page.getByTestId('package-message')).toHaveText('Project package written.', {
    timeout: 60_000,
  });
  await app.close();

  // The other computer: the original photos are gone and the app has no cache yet.
  rmSync(dirname(original.photos[0]!.path), { recursive: true });
  const other = await launchApp();
  const otherPage = await other.firstWindow();
  await otherPage.getByTestId('app-version').waitFor();
  const parent = mkdtempSync(join(tmpdir(), 'sd-unpacked-'));
  await stubOpenDialogs(other, [zip, parent]);
  await clickMenu(other, 'file.openPackage');

  await expect(otherPage.getByTestId('project-name')).toHaveText('Grid', { timeout: 60_000 });
  const unpacked = join(parent, 'Grid', 'Grid.sdalbum');
  expect(existsSync(unpacked)).toBe(true);
  await expect(otherPage.getByTestId('spread-thumb')).toHaveCount(2);
  await expect(otherPage.getByTestId('frame')).toHaveCount(2);
  await expect(otherPage.getByTestId('missing-notice')).toHaveCount(0);
  // Previews were made on this computer, so every frame shows its photo.
  await expect
    .poll(() =>
      otherPage.$$eval('[data-testid="frame"] img', (imgs) =>
        imgs.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);

  const opened = readProject(unpacked);
  expect(opened.photos.map((p) => p.path).every((p) => p.startsWith('photos/'))).toBe(true);
  expect(opened.photos.map((p) => p.quickHash)).toEqual(original.photos.map((p) => p.quickHash));
  expect(opened.spreads).toEqual(original.spreads);
  for (const p of opened.photos) {
    expect(sha(join(parent, 'Grid', ...p.path.split('/')))).toBe(hashes.get(p.quickHash));
  }
  await other.close();
});
