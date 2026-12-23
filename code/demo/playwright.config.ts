import { defineConfig } from '@playwright/test';

/** Records the GIFs of the README (`npm run docs:gifs`); not part of the tests.
 * Leave the mouse alone meanwhile: the windows are on screen, and the real pointer gets into them. */
export default defineConfig({
  testDir: '.',
  testMatch: 'readme.ts',
  timeout: 120_000,
  // Each GIF starts its own app, so they record side by side.
  fullyParallel: true,
  workers: 3,
  reporter: [['list']],
  outputDir: '../test-results',
});
