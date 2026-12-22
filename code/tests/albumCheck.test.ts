import { describe, expect, it } from 'vitest';
import { frameDpi, lowDpiFrames } from '@shared/albumCheck';
import type { Frame, Photo, Spread } from '@shared/model';

const photo = (id: string, widthPx: number, heightPx: number): Photo => ({
  id,
  path: `/shoot/${id}.jpg`,
  size: 1,
  mtime: 0,
  quickHash: id.padEnd(40, '0'),
  widthPx,
  heightPx,
  faces: [],
});

const frame = (id: string, photoId: string, w: number, h: number, zoom = 1): Frame => ({
  id,
  photoId,
  rect: { x: 0, y: 0, w, h },
  crop: { zoom, cx: 0.5, cy: 0.5, rotation: 0 },
});

const spread = (...frames: Frame[]): Spread => ({ id: crypto.randomUUID(), mode: 'free', texts: [], frames });

describe('album check', () => {
  it('prints 3000 px over 254 mm at 300 DPI, half that when zoomed 2×', () => {
    const p = photo('a', 3000, 2000);
    expect(frameDpi(frame('f', 'a', 254, 169), p)).toBe(300);
    expect(frameDpi(frame('f', 'a', 254, 169, 2), p)).toBe(150);
  });

  it('lists only frames under 200 DPI, with their spread', () => {
    const photos = [photo('big', 6000, 4000), photo('small', 1200, 800)];
    const spreads = [spread(frame('f1', 'big', 254, 169)), spread(frame('f2', 'small', 254, 169))];
    expect(lowDpiFrames({ spreads, photos })).toEqual([
      { spreadIndex: 1, frameId: 'f2', photoId: 'small', dpi: 120 },
    ]);
  });
});
