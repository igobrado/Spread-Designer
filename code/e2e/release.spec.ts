import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { makePhotoFolder } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu, stubOpenDialog } from './menu';
import { createProjectViaUi, importFolder } from './project';
import { openAlbum } from './spreads';

test.setTimeout(240_000);

test('a crashed worker is written to the log and the app keeps working', async () => {
  const out = mkdtempSync(join(tmpdir(), 'sd-crash-out-'));
  const groups = Array.from({ length: 12 }, (_, i) => [String(i % 6), String((i + 1) % 6)]);
  const { app, page } = await openAlbum(groups);
  const userData = await app.evaluate(({ app: a }) => a.getPath('userData'));

  await clickMenu(app, 'file.export');
  await stubOpenDialog(app, out);
  await page.getByRole('dialog', { name: 'Export for Lab' }).getByRole('button', { name: 'Export…' }).click();
  // Kill one export worker as soon as it runs.
  await expect
    .poll(
      () =>
        app.evaluate(({ app: a }) => {
          const worker = a.getAppMetrics().find((m) => m.type === 'Utility' && m.name === 'Album export');
          if (!worker) return false;
          process.kill(worker.pid);
          return true;
        }),
      { intervals: [20] },
    )
    .toBe(true);

  await expect(page.getByTestId('export-progress')).toHaveText(/Exported \d+ of 12 spreads/, {
    timeout: 120_000,
  });
  await expect(page.getByTestId('export-error').first()).toContainText('The export worker stopped');
  const log = join(userData, 'logs', 'main.log');
  await expect
    .poll(() => existsSync(log) && readFileSync(log, 'utf-8'))
    .toContain('Process stopped: Album export');

  // The app goes on: the next export runs on a new worker and every spread is written.
  await clickMenu(app, 'view.nextSpread');
  await expect(page.getByTestId('spread-thumb').nth(1)).toHaveAttribute('aria-current', 'true');
  const again = mkdtempSync(join(tmpdir(), 'sd-crash-again-'));
  await clickMenu(app, 'file.export');
  await stubOpenDialog(app, again);
  await page.getByRole('dialog', { name: 'Export for Lab' }).getByRole('button', { name: 'Export…' }).click();
  await expect(page.getByTestId('export-progress')).toHaveText('Exported 12 of 12 spreads', {
    timeout: 120_000,
  });
  expect(readdirSync(again)).toHaveLength(12);
  await app.close();
});

test('the whole flow works offline and the app opens no network connection', async () => {
  const photos = mkdtempSync(join(tmpdir(), 'sd-offline-'));
  const out = mkdtempSync(join(tmpdir(), 'sd-offline-out-'));
  await makePhotoFolder(photos, 24);

  const app = await launchApp();
  // Record every request the windows make and every socket main opens, with the network off.
  await app.evaluate(({ session }) => {
    const seen: string[] = [];
    (globalThis as unknown as { __net: string[] }).__net = seen;
    session.defaultSession.enableNetworkEmulation({ offline: true });
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, done) => {
      seen.push(details.url);
      done({});
    });
    const net = (process as unknown as { mainModule: NodeJS.Module }).mainModule.require('node:net') as {
      Socket: { prototype: { connect: (...args: unknown[]) => unknown } };
    };
    const connect = net.Socket.prototype.connect;
    net.Socket.prototype.connect = function (this: unknown, ...args: unknown[]) {
      seen.push(`socket ${JSON.stringify(args[0])}`);
      return connect.apply(this, args);
    };
  });
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await createProjectViaUi(app, page, 'Offline');
  await importFolder(page, photos, 24);
  await clickMenu(app, 'album.autoDesign');
  const design = page.getByRole('dialog', { name: 'Auto Design Album' });
  await design.getByRole('button', { name: 'Design Album' }).click();
  await expect(page.getByTestId('spreads-summary')).toHaveText(/\d+ spreads/);

  await clickMenu(app, 'file.export');
  await stubOpenDialog(app, out);
  await page.getByRole('dialog', { name: 'Export for Lab' }).getByRole('button', { name: 'Export…' }).click();
  await expect(page.getByTestId('export-progress')).toHaveText(/Exported (\d+) of \1 spreads/, {
    timeout: 120_000,
  });
  expect(readdirSync(out).length).toBeGreaterThan(0);

  const seen = await app.evaluate(() => (globalThis as unknown as { __net: string[] }).__net);
  expect(seen).toEqual([]);
  await app.close();
});
