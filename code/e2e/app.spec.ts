import { expect, test, type ElectronApplication } from '@playwright/test';
import type { RendererApi } from '../src/shared/ipc';
import { launchApp } from './launch';

let app: ElectronApplication;

test.beforeAll(async () => {
  app = await launchApp();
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

test('main serves the built-in Fravero lab profile', async () => {
  const page = await app.firstWindow();
  const profiles = await page.evaluate(() =>
    (globalThis as unknown as { api: RendererApi }).api.lab.listProfiles(),
  );
  expect(profiles.map((p) => p.id)).toContain('fravero-prophoto');
  const fravero = profiles.find((p) => p.id === 'fravero-prophoto');
  expect(fravero?.products).toHaveLength(7);
});
