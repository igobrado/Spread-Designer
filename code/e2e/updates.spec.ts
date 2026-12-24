import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { launchApp } from './launch';
import { clickMenu } from './menu';

/** An update feed on this computer that offers `version`. */
async function feed(version: string): Promise<{ server: Server; url: string }> {
  const yml = `version: ${version}\nfiles:\n  - url: a.dmg\n    sha512: x\n    size: 1\npath: a.dmg\nsha512: x\nreleaseDate: '2026-12-24T00:00:00.000Z'\n`;
  const server = createServer((req, res) => {
    if (/\/latest[a-z0-9-]*\.yml/.test(req.url ?? '')) res.end(yml);
    else res.writeHead(404).end();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

test.afterEach(() => {
  delete process.env['SD_UPDATE_FEED'];
});

test('Check for Updates says when the app is not an installed one', async () => {
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await expect(page.getByTestId('update-status')).toHaveCount(0);
  await clickMenu(app, 'help.checkUpdates');
  await expect(page.getByTestId('update-status')).toContainText('only in the installed app');
  await page.getByTestId('update-status').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('update-status')).toHaveCount(0);
  await app.close();
});

test('a new version is offered on macOS with the download for this Mac', async () => {
  test.skip(process.platform !== 'darwin', 'Windows downloads and installs it instead');
  const { server, url } = await feed('99.0.0');
  process.env['SD_UPDATE_FEED'] = url;
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await app.evaluate(({ shell }) => {
    shell.openExternal = (link) => {
      (globalThis as unknown as { __opened: string }).__opened = link;
      return Promise.resolve();
    };
  });
  await clickMenu(app, 'help.checkUpdates');
  const notice = page.getByTestId('update-status');
  await expect(notice).toContainText('Version 99.0.0 is available');
  await notice.getByRole('button', { name: 'Download' }).click();
  await expect
    .poll(() => app.evaluate(() => (globalThis as unknown as { __opened?: string }).__opened))
    .toMatch(/\/v99\.0\.0\/Spread-Designer-99\.0\.0-(arm64|x64)\.dmg$/);
  await app.close();
  server.close();
});

test('the newest version and a feed that cannot be reached are both reported', async () => {
  const { server, url } = await feed('0.0.1');
  process.env['SD_UPDATE_FEED'] = url;
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await clickMenu(app, 'help.checkUpdates');
  const notice = page.getByTestId('update-status');
  await expect(notice).toContainText('is the newest');
  await new Promise((done) => {
    server.close(done);
    server.closeAllConnections();
  });
  await clickMenu(app, 'help.checkUpdates');
  await expect(notice).toContainText('Could not check for updates');
  await app.close();
});
