import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { RectMm } from '../src/shared/model';
import { clickMenu } from './menu';
import { openAlbum, readProject } from './spreads';

test.setTimeout(120_000);

const inside = (r: RectMm, safe: RectMm): boolean =>
  r.x >= safe.x - 1e-6 &&
  r.y >= safe.y - 1e-6 &&
  r.x + r.w <= safe.x + safe.w + 1e-6 &&
  r.y + r.h <= safe.y + safe.h + 1e-6;

test('30×20 to 20×20: no frame or text outside the safe zone; one undo step', async () => {
  // Spread 2 is free, with a frame and a text near the right edge of the 30×20 spread.
  const { app, page, file } = await openAlbum(
    [
      ['0', '1', '2'],
      ['3', '4'],
    ],
    {
      edit: (p) => ({
        ...p,
        spreads: p.spreads.map((s, i) =>
          i === 1
            ? {
                id: s.id,
                mode: 'free',
                frames: s.frames.map((f, k) =>
                  k === 0 ? { ...f, rect: { x: 480, y: 120, w: 84, h: 56 } } : f,
                ),
                texts: [
                  {
                    id: 't1',
                    rect: { x: 420, y: 180, w: 140, h: 24 },
                    text: 'Ana & Marko',
                    fontFamily: 'Georgia',
                    fontSizePt: 24,
                    lineHeight: 1.2,
                    align: 'center',
                    color: '#222222',
                  },
                ],
              }
            : s,
        ),
      }),
    },
  );
  const before = readProject(file);
  await clickMenu(app, 'album.changeFormat');
  const dialog = page.getByRole('dialog', { name: 'Change Format' });
  await dialog.getByLabel('Format (cm)').selectOption({ label: '20x20 — 384 × 210 mm' });
  await dialog.getByRole('button', { name: 'Change Format' }).click();
  await expect(dialog).toHaveCount(0);

  await expect.poll(() => readProject(file).lab.formatId).toBe('20x20');
  const after = readProject(file);
  const safe = { x: 8, y: 8, w: 384 - 16, h: 210 - 16 };
  for (const spread of after.spreads) {
    for (const f of spread.frames) expect(inside(f.rect, safe), JSON.stringify(f.rect)).toBe(true);
    for (const t of spread.texts) expect(inside(t.rect, safe), JSON.stringify(t.rect)).toBe(true);
  }
  expect(await page.getByTestId('spread').evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(384);

  await clickMenu(app, 'edit.undo');
  await expect.poll(() => readProject(file)).toEqual(before);
  await app.close();
});

test('an own lab profile is validated like a built-in one, saved, and offered for the project', async () => {
  const { app, page } = await openAlbum([['0']]);
  await clickMenu(app, 'lab.profiles');
  const dialog = page.getByRole('dialog', { name: 'Lab Profiles' });
  await dialog.getByLabel('Lab name').fill('Studio Lab');
  await dialog.getByLabel('Product name').fill('Layflat Album');
  await dialog.getByLabel('Binding').selectOption('layflat');
  await dialog.getByLabel('Spreads (min–max)', { exact: true }).fill('40');
  await dialog.getByLabel('Spreads (min–max) max').fill('10');
  await dialog.getByLabel('Format name').fill('30x20');
  await dialog.getByLabel('Width (mm)').fill('606');
  await dialog.getByLabel('Height (mm)').fill('206');

  // Invalid: the validator's own message, as for a broken built-in file.
  await dialog.getByRole('button', { name: 'Save Profile' }).click();
  await expect(dialog.getByTestId('profile-errors')).toContainText(
    'products[0].spreads: min is greater than max',
  );

  await dialog.getByLabel('Spreads (min–max)', { exact: true }).fill('10');
  await dialog.getByLabel('Spreads (min–max) max').fill('40');
  await dialog.getByRole('button', { name: 'Save Profile' }).click();
  await expect(dialog.getByTestId('profile-saved')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();

  const userData = await app.evaluate(({ app: a }) => a.getPath('userData'));
  const saved = JSON.parse(readFileSync(join(userData, 'lab-profiles', 'user-studio-lab.json'), 'utf-8')) as {
    products: { formats: { spreadPx: number[] }[] }[];
  };
  expect(saved.products[0]!.formats[0]!.spreadPx).toEqual([7157, 2433]);

  await clickMenu(app, 'album.changeFormat');
  const change = page.getByRole('dialog', { name: 'Change Format' });
  await expect(change.getByLabel('Lab')).toContainText('Studio Lab');
  await app.close();
});
