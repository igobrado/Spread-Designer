import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { launchApp } from './launch';
import { clickMenu as click } from './menu';
import { createProjectViaUi } from './project';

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

const clickMenu = (id: string): Promise<void> => click(app, id);

const bodyBackground = (): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('switching theme changes colours without a restart', async () => {
  await clickMenu('view.theme.dark');
  await expect.poll(bodyBackground).toBe('rgb(14, 14, 15)');
  await clickMenu('view.theme.light');
  await expect.poll(bodyBackground).toBe('rgb(255, 255, 255)');
});

test('the top bar button switches the theme, and the menu and settings follow', async () => {
  const marked = (id: string): Promise<boolean | undefined> =>
    app.evaluate(({ Menu }, item) => Menu.getApplicationMenu()?.getMenuItemById(item)?.checked, id);
  await clickMenu('view.theme.dark');
  await expect.poll(bodyBackground).toBe('rgb(14, 14, 15)');
  await page.getByRole('button', { name: 'Switch to Light Theme' }).click();
  await expect.poll(bodyBackground).toBe('rgb(255, 255, 255)');
  await expect.poll(() => marked('view.theme.light')).toBe(true);
  await page.getByRole('button', { name: 'Switch to Dark Theme' }).click();
  await expect.poll(bodyBackground).toBe('rgb(14, 14, 15)');
  await expect.poll(() => marked('view.theme.dark')).toBe(true);
});

test('menu actions hide and show panels and switch modules', async () => {
  await createProjectViaUi(app, page, 'Panels');
  await expect(page.getByTestId('panel-photos')).toBeVisible();
  await clickMenu('view.toggleLeftPanel');
  await expect(page.getByTestId('panel-photos')).toHaveCount(0);
  await clickMenu('view.toggleLeftPanel');
  await expect(page.getByTestId('panel-photos')).toBeVisible();

  // The photos of each spread are in a strip once the album has spreads.
  await expect(page.getByTestId('panel-spreads')).toHaveCount(0);
  await clickMenu('album.addSpread');
  await expect(page.getByTestId('panel-spreads')).toBeVisible();
  await clickMenu('view.toggleBottomPanel');
  await expect(page.getByTestId('panel-spreads')).toHaveCount(0);
  await clickMenu('view.toggleRightPanel');
  await expect(page.getByTestId('panel-inspector')).toHaveCount(0);
  await page.getByTestId('toggle-inspector').click();
  await expect(page.getByTestId('panel-inspector')).toBeVisible();
  await page.getByTestId('toggle-photos').click();
  await expect(page.getByTestId('panel-photos')).toHaveCount(0);
  await page.getByTestId('toggle-photos').click();

  // Library shows the filters on the left; Review shows the album overview.
  await clickMenu('view.library');
  await expect(page.getByTestId('panel-filters')).toBeVisible();
  await expect(page.getByTestId('module-library')).toHaveAttribute('aria-pressed', 'true');
  await clickMenu('view.review');
  await expect(page.getByTestId('album-overview')).toBeVisible();
  await page.getByTestId('module-design').click();
  await expect(page.getByTestId('album-overview')).toHaveCount(0);
});

test('? opens the shortcut list generated from the registry', async () => {
  await page.locator('body').press('Shift+Slash');
  const dialog = page.getByRole('dialog', { name: 'Keyboard Shortcuts' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Show/Hide Photos');
  await expect(dialog).toContainText('F7');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('hiding the right panel closes the layouts in it too, and showing it brings the inspector', async () => {
  await createProjectViaUi(app, page, 'Layouts');
  await clickMenu('album.addSpread');
  await page.getByTestId('layouts-toggle').click();
  await expect(page.getByTestId('panel-layouts')).toContainText('Add photos to see layouts.');
  await expect(page.getByTestId('toggle-inspector')).toHaveAttribute('aria-pressed', 'true');
  await clickMenu('view.toggleRightPanel');
  await expect(page.getByTestId('panel-layouts')).toHaveCount(0);
  await expect(page.getByTestId('panel-inspector')).toHaveCount(0);
  await page.getByTestId('toggle-inspector').click();
  await expect(page.getByTestId('panel-inspector')).toBeVisible();
});

test('the interface uses its own font, also offline', async () => {
  const loaded = await page.evaluate(async () => {
    const fonts = await document.fonts.load("16px 'Spread Designer UI'", 'Šuma');
    return fonts.map((f) => f.status);
  });
  expect(loaded).toEqual(['loaded', 'loaded']);
});
