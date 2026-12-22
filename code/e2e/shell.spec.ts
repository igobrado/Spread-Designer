import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { launchApp } from './launch';

let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  app = await launchApp();
  page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
});

test.afterEach(async () => {
  await app.close();
});

async function clickMenu(id: string): Promise<void> {
  await app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId);
    if (!item) throw new Error(`Menu item ${itemId} not found`);
    item.click();
  }, id);
}

const bodyBackground = (): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('switching theme changes colours without a restart', async () => {
  await clickMenu('view.theme.dark');
  await expect.poll(bodyBackground).toBe('rgb(31, 31, 31)');
  await clickMenu('view.theme.light');
  await expect.poll(bodyBackground).toBe('rgb(236, 236, 236)');
});

test('menu actions hide and show panels', async () => {
  await expect(page.getByTestId('panel-left')).toBeVisible();
  await clickMenu('view.toggleLeftPanel');
  await expect(page.getByTestId('panel-left')).toHaveCount(0);
  await clickMenu('view.toggleLeftPanel');
  await expect(page.getByTestId('panel-left')).toBeVisible();

  await clickMenu('view.toggleBottomPanel');
  await expect(page.getByTestId('panel-bottom')).toHaveCount(0);
});

test('? opens the shortcut list generated from the registry', async () => {
  await page.locator('body').press('Shift+Slash');
  const dialog = page.getByRole('dialog', { name: 'Keyboard Shortcuts' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Show/Hide Photos Panel');
  await expect(dialog).toContainText('F7');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
