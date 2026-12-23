import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron, type ElectronApplication } from '@playwright/test';

/**
 * Starts the built app with a fresh, empty user-data folder (or the given one). With SD_APP_PATH
 * set (the release workflow), starts that packaged app instead.
 */
export async function launchApp(
  userData: string = mkdtempSync(join(tmpdir(), 'sd-e2e-')),
): Promise<ElectronApplication> {
  const packaged = process.env['SD_APP_PATH'];
  return electron.launch({
    ...(packaged ? { executablePath: resolve(packaged), args: [] } : { args: [resolve(__dirname, '..')] }),
    env: { ...process.env, SD_USER_DATA_DIR: userData } as Record<string, string>,
  });
}
