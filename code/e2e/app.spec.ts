import { resolve } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

let app: ElectronApplication;

test.beforeAll(async () => {
  app = await electron.launch({ args: [resolve(__dirname, '..')] });
});

test.afterAll(async () => {
  await app.close();
});

test('opens the main window with the app version', async () => {
  const window = await app.firstWindow();
  await expect(window).toHaveTitle('Spread Designer');
  await expect(window.getByTestId('app-version')).toHaveText(/^v\d+\.\d+\.\d+$/);
});

test('renderer has no access to Node', async () => {
  const window = await app.firstWindow();
  const globals = await window.evaluate(() => ({
    require: typeof (globalThis as Record<string, unknown>)['require'],
    process: typeof (globalThis as Record<string, unknown>)['process'],
    api: typeof (globalThis as Record<string, unknown>)['api'],
  }));
  expect(globals).toEqual({ require: 'undefined', process: 'undefined', api: 'object' });
});
