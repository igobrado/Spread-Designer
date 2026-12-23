import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { Frame, Project } from '../src/shared/model';
import { makePhoto } from '../tests/fixtures/images';
import { launchApp } from './launch';
import { clickMenu } from './menu';
import { createProjectViaUi, importFolder } from './project';

test.setTimeout(120_000);

const readProject = (file: string): Project => JSON.parse(readFileSync(file, 'utf-8')) as Project;

/** A Soft book project with one free spread of `count` frames, opened in the app. */
async function openTenFrameSpread(
  count = 10,
): Promise<{ app: ElectronApplication; page: Page; file: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'sd-editor-'));
  const colors = ['#c94', '#7ab', '#a6c', '#5a7', '#d77'];
  await Promise.all(
    Array.from({ length: count }, (_, i) =>
      makePhoto(join(dir, `${i}.jpg`), { width: 3000, height: 2000, color: colors[i % 5]! }),
    ),
  );
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.getByTestId('app-version').waitFor();
  const file = await createProjectViaUi(app, page, 'Editor');
  await importFolder(page, dir, count);
  await expect.poll(() => readProject(file).photos.length).toBe(count);

  const saved = readProject(file);
  const frames: Frame[] = saved.photos.map((p, i) => ({
    id: `f${i}`,
    photoId: p.id,
    rect: { x: 10 + (i % 5) * 111, y: 10 + Math.floor(i / 5) * 99, w: 108, h: 96 },
    crop: { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 },
  }));
  saved.spreads = [{ id: 's1', mode: 'free', frames, texts: [] }];
  writeFileSync(file, JSON.stringify(saved));
  await app.evaluate(({ BrowserWindow }, path) => {
    BrowserWindow.getAllWindows()[0]!.webContents.send('project:open-request', path);
  }, file);
  await expect(page.getByTestId('frame')).toHaveCount(count);
  return { app, page, file };
}

test('guides follow the lab format and the project settings', async () => {
  const { app, page } = await openTenFrameSpread(2);
  const attrs = (id: string, names: string[]) =>
    page.getByTestId(id).evaluate((el, n) => n.map((a) => Number(el.getAttribute(a))), names);
  expect(await attrs('guide-trim', ['x', 'y', 'width', 'height'])).toEqual([0, 0, 574, 216]);
  // The album's first spread prints only its right page: 8 mm from the edges, 10 mm from the fold.
  expect(await attrs('guide-safe', ['x', 'y', 'width', 'height'])).toEqual([297, 8, 269, 200]);
  expect(await attrs('guide-gutter', ['x', 'width'])).toEqual([277, 20]);
  expect(await attrs('guide-centre', ['x1', 'x2'])).toEqual([287, 287]);
  expect(
    await page
      .getByTestId('spread')
      .evaluate((el) => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight]),
  ).toEqual([574, 216]);
  // 3000 px over 108 mm prints at ~705 DPI: no warning.
  await expect(page.getByTestId('low-dpi')).toHaveCount(0);
  await app.close();
});

test('undo and redo from the Edit menu', async () => {
  const { app, page, file } = await openTenFrameSpread(2);
  await page.getByTestId('photo-grid').getByRole('option', { name: '0.jpg' }).click();
  await page.keyboard.press('5');
  await expect.poll(() => readProject(file).photos.find((p) => p.path.endsWith('0.jpg'))?.rating).toBe(5);
  await clickMenu(app, 'edit.undo');
  await expect
    .poll(() => readProject(file).photos.find((p) => p.path.endsWith('0.jpg'))?.rating)
    .toBeUndefined();
  await clickMenu(app, 'edit.redo');
  await expect.poll(() => readProject(file).photos.find((p) => p.path.endsWith('0.jpg'))?.rating).toBe(5);
  await app.close();
});

test('pan and zoom on a spread with 10 photos stay smooth', async () => {
  const { app, page } = await openTenFrameSpread(10);
  // Let previews load and decode first.
  await expect
    .poll(() =>
      page
        .locator('.frame-photo')
        .evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true);

  const result = await page.getByTestId('spread-host').evaluate(async (host) => {
    const longTasks: number[] = [];
    const observer = new PerformanceObserver((list) =>
      list.getEntries().forEach((e) => longTasks.push(e.duration)),
    );
    observer.observe({ type: 'longtask' });
    const deltas: number[] = [];
    await new Promise<void>((done) => {
      let last = 0;
      let n = 0;
      const box = host.getBoundingClientRect();
      const tick = (t: number): void => {
        if (last) deltas.push(t - last);
        last = t;
        const zoom = n % 120 < 60;
        host.dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: zoom ? (n % 60 < 30 ? -12 : 12) : 0,
            deltaX: zoom ? 0 : n % 60 < 30 ? 6 : -6,
            ctrlKey: zoom,
            clientX: box.left + box.width / 2,
            clientY: box.top + box.height / 2,
            cancelable: true,
          }),
        );
        if (++n < 240) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    observer.disconnect();
    deltas.sort((a, b) => a - b);
    return {
      longTasks,
      p95: deltas[Math.floor(deltas.length * 0.95)]!,
      median: deltas[Math.floor(deltas.length / 2)]!,
    };
  });
  console.log(`frame interval median ${result.median.toFixed(1)} ms, p95 ${result.p95.toFixed(1)} ms`);
  expect(result.longTasks).toEqual([]);
  // One frame at 60 Hz is 16.7 ms; allow timer jitter.
  expect(result.p95).toBeLessThan(18);
  await app.close();
});
