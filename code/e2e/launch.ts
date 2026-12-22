import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron, type ElectronApplication } from '@playwright/test';

/** Starts the built app with a fresh, empty user-data folder. */
export async function launchApp(): Promise<ElectronApplication> {
  const userData = mkdtempSync(join(tmpdir(), 'sd-e2e-'));
  return electron.launch({
    args: [resolve(__dirname, '..')],
    env: { ...process.env, SD_USER_DATA_DIR: userData } as Record<string, string>,
  });
}
