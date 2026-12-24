import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { makePhotoFolder } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu, stubOpenDialog } from './menu';
import { createProjectViaUi, importFolder } from './project';
import { canvas, openAlbum, readProject } from './spreads';

test.setTimeout(240_000);

/** Records long tasks in the renderer from now on; read them with `longTasks`. */
async function watchLongTasks(page: Page): Promise<void> {
  await page.evaluate(() => {
    const store = globalThis as unknown as { __long: number[] };
    store.__long = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) store.__long.push(entry.duration);
    }).observe({ type: 'longtask' });
  });
}

/** Bounding box of the near-black pixels of a raw image. */
function inkBox(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
  area = { left: 0, top: 0, right: width, bottom: height },
): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = Math.max(0, area.top); y < Math.min(height, area.bottom); y++) {
    for (let x = Math.max(0, area.left); x < Math.min(width, area.right); x++) {
      const i = (y * width + x) * channels;
      if (data[i]! + data[i + 1]! + data[i + 2]! < 120) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x + 1);
        y1 = Math.max(y1, y + 1);
      }
    }
  }
  return { x0, y0, x1, y1 };
}

const longTasks = (page: Page): Promise<number[]> =>
  page.evaluate(() => (globalThis as unknown as { __long: number[] }).__long);

test('auto-design 40 spreads, export them in the background at the lab size while editing', async () => {
  const photos = mkdtempSync(join(tmpdir(), 'sd-export-photos-'));
  const out = mkdtempSync(join(tmpdir(), 'sd-export-out-'));
  await makePhotoFolder(photos, 60);

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  await createProjectViaUi(app, page, 'Ana & Marko');
  await importFolder(page, photos, 60);

  await clickMenu(app, 'album.autoDesign');
  const design = page.getByRole('dialog', { name: 'Auto Design Album' });
  await design.getByLabel('Spreads').fill('40');
  await design.getByLabel('Min photos per spread').fill('1');
  await design.getByLabel('Max photos per spread').fill('2');
  await design.getByRole('button', { name: 'Design Album' }).click();
  await expect(page.getByTestId('spreads-summary')).toHaveText('40 spreads');

  await clickMenu(app, 'file.export');
  const dialog = page.getByRole('dialog', { name: 'Export for Lab' });
  await expect(dialog.getByTestId('export-size')).toHaveText('6780 × 2551 px per spread at 300 DPI, sRGB.');
  await stubOpenDialog(app, out);
  await watchLongTasks(page);
  await dialog.getByRole('button', { name: 'Export…' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('export-progress')).toContainText('of 40');

  // Editing goes on while the spreads are exported.
  await clickMenu(app, 'view.nextSpread');
  await expect(page.getByTestId('spread-thumb').nth(1)).toHaveAttribute('aria-current', 'true');

  await expect(page.getByTestId('export-progress')).toHaveText('Exported 40 of 40 spreads', {
    timeout: 180_000,
  });
  const blocking = (await longTasks(page)).filter((d) => d > 100);
  expect(blocking, 'long tasks during export').toEqual([]);

  const files = readdirSync(out).sort();
  expect(files).toEqual(
    Array.from({ length: 40 }, (_, i) => `Ana & Marko_${String(i + 1).padStart(2, '0')}.jpg`),
  );
  for (const name of [files[0]!, files[39]!]) {
    const meta = await sharp(join(out, name)).metadata();
    expect([meta.width, meta.height, meta.density, meta.format]).toEqual([6780, 2551, 300, 'jpeg']);
  }
  await app.close();
});

test('a missing photo stops only its spread; text lands where the editor shows it (±0.5 mm)', async () => {
  const out = mkdtempSync(join(tmpdir(), 'sd-export-out-'));
  const text = {
    id: 't1',
    rect: { x: 297, y: 88, w: 80, h: 40 },
    text: '████',
    fontFamily: 'DejaVu Sans',
    fontSizePt: 30,
    lineHeight: 1.2,
    align: 'center' as const,
    color: '#000000',
    z: 10,
  };
  const { app, page, file } = await openAlbum([['0', '2'], ['3']], {
    edit: (p) => ({
      ...p,
      settings: { ...p.settings, background: '#ffffff' },
      spreads: p.spreads.map((s, i) => (i === 0 ? { ...s, texts: [text] } : s)),
    }),
  });
  const photo3 = readProject(file).photos.find((p) => p.path.endsWith('3.jpg'))!.path;
  rmSync(photo3);

  // Where the editor draws the text's ink, in mm of the spread: a screenshot zoomed in so one
  // screen pixel is well under 0.5 mm.
  // The layouts are hidden, so all of the zoomed text is in view.
  const zoom = async (): Promise<number> =>
    Number(await page.locator('.spread-stage').first().getAttribute('data-zoom'));
  const fitted = await zoom();
  await page.getByTestId('layouts-toggle').click();
  await expect.poll(zoom).toBeGreaterThan(fitted);
  for (let i = 0; i < 6; i++) await clickMenu(app, 'view.zoomIn');
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  const view = await page.evaluate(() => {
    const r = document.querySelector('[data-testid="spread"]')!.getBoundingClientRect();
    const t = document.querySelector('[data-testid="text-box"]')!.getBoundingClientRect();
    const d = devicePixelRatio;
    // The text box in screenshot pixels, and 3 mm around it: a fallback font can draw past its line.
    const pad = (3 * r.width) / 574;
    const area = {
      left: Math.floor((t.left - pad) * d),
      top: Math.floor((t.top - pad) * d),
      right: Math.ceil((t.right + pad) * d),
      bottom: Math.ceil((t.bottom + pad) * d),
    };
    return { left: r.left, top: r.top, width: r.width, dpr: d, area };
  });
  const png = await page.screenshot();
  const shot = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ink = inkBox(shot.data, shot.info.width, shot.info.height, shot.info.channels, view.area);
  const screenMm = canvas.w / (view.width * view.dpr);
  expect(1 / screenMm, 'screen px per mm').toBeGreaterThan(4);
  const editor = {
    x0: (ink.x0 - view.left * view.dpr) * screenMm,
    x1: (ink.x1 - view.left * view.dpr) * screenMm,
    y0: (ink.y0 - view.top * view.dpr) * screenMm,
    y1: (ink.y1 - view.top * view.dpr) * screenMm,
  };

  await clickMenu(app, 'file.export');
  const dialog = page.getByRole('dialog', { name: 'Export for Lab' });
  await stubOpenDialog(app, out);
  await dialog.getByRole('button', { name: 'Export…' }).click();
  await expect(page.getByTestId('export-progress')).toHaveText('Exported 1 of 2 spreads', {
    timeout: 60_000,
  });
  await expect(page.getByTestId('export-error')).toHaveText('Spread 2: Photo not found: 3.jpg');
  expect(readdirSync(out)).toEqual(['Grid_01.jpg']);
  expect(existsSync(join(out, 'Grid_02.jpg'))).toBe(false);

  // The text's ink in the exported file, in mm.
  const { data, info } = await sharp(join(out, 'Grid_01.jpg')).raw().toBuffer({ resolveWithObject: true });
  const { x0, y0, x1, y1 } = inkBox(data, info.width, info.height, info.channels);
  const pxPerMm = info.width / canvas.w;
  const exported = { x0: x0 / pxPerMm, x1: x1 / pxPerMm, y0: y0 / pxPerMm, y1: y1 / pxPerMm };
  // The editor's side is read off a screenshot, so it can be one screen pixel out.
  for (const k of ['x0', 'x1', 'y0', 'y1'] as const) {
    expect(
      Math.abs(exported[k] - editor[k]),
      `${k}: export ${exported[k]} vs editor ${editor[k]}`,
    ).toBeLessThanOrEqual(0.5 + screenMm);
  }
  await app.close();
});
