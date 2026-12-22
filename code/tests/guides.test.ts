import { describe, expect, it } from 'vitest';
import { guidesFor } from '@shared/guides';
import { getProduct, spreadSizeMm } from '@shared/lab';
import { createProject } from '@shared/project';
import { fraveroProfile } from './helpers';

describe('editor guides (E6)', () => {
  it('follow the lab format and the project settings', () => {
    const profile = fraveroProfile();
    const project = createProject({ name: 'A', profile, productId: 'soft-book', formatId: '30x20' });
    const size = spreadSizeMm(profile, 'soft-book', '30x20');
    const g = guidesFor({ w: size.width, h: size.height }, project.settings);
    expect(g.trim).toEqual({ x: 0, y: 0, w: 574, h: 216 });
    expect(g.safe).toEqual({ x: 8, y: 8, w: 558, h: 200 });
    expect(g.centreX).toBe(287);
    expect(g.gutter).toEqual({ x: 277, y: 0, w: 20, h: 216 });
    expect(getProduct(profile, 'soft-book')!.binding).toBe('magazine');
  });

  it('mark the page that is not printed and keep the safe zone on the other one', () => {
    const settings = { safeZoneMm: 8, gutterZoneMm: 10 };
    const first = guidesFor({ w: 574, h: 216 }, settings, 'right');
    expect(first.blank).toEqual({ x: 0, y: 0, w: 287, h: 216 });
    expect(first.safe).toEqual({ x: 297, y: 8, w: 269, h: 200 });
    expect(guidesFor({ w: 574, h: 216 }, settings).blank).toBeUndefined();
  });

  it('have no fold zone for layflat books', () => {
    const profile = fraveroProfile();
    const project = createProject({ name: 'A', profile, productId: 'wedding-book', formatId: '30x20' });
    expect(guidesFor({ w: 540, h: 203 }, project.settings).gutter).toBeUndefined();
  });
});
