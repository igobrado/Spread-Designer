import { describe, expect, it } from 'vitest';
import { createProject, projectFileName } from '@shared/project';
import { fraveroProfile } from './helpers';

const base = {
  name: '  Ana & Marko  ',
  profile: fraveroProfile(),
  productId: 'soft-book',
  formatId: '30x20',
};

describe('createProject (P1)', () => {
  it('fills settings from the lab profile and product binding', () => {
    const project = createProject({ ...base, client: 'Ana', weddingDate: '2026-06-20' }, 'id-1');
    expect(project).toMatchObject({
      schemaVersion: 1,
      id: 'id-1',
      name: 'Ana & Marko',
      client: 'Ana',
      weddingDate: '2026-06-20',
      lab: { profileId: 'fravero-prophoto', productId: 'soft-book', formatId: '30x20' },
      settings: { marginMm: 10, safeZoneMm: 8, gutterZoneMm: 10, gapMm: 3 },
      photos: [],
      spreads: [],
    });
  });

  it('uses no gutter zone for lay flat products', () => {
    const project = createProject({ ...base, productId: 'wedding-book', formatId: '30x20' });
    expect(project.settings.gutterZoneMm).toBe(0);
  });

  it('omits empty optional fields', () => {
    const project = createProject({ ...base, client: '   ' });
    expect(project).not.toHaveProperty('client');
    expect(project).not.toHaveProperty('weddingDate');
  });

  it('rejects an empty name and unknown products or formats', () => {
    expect(() => createProject({ ...base, name: ' ' })).toThrow(/name/);
    expect(() => createProject({ ...base, productId: 'nope' })).toThrow(/nope/);
    expect(() => createProject({ ...base, formatId: '99x99' })).toThrow(/99x99/);
  });
});

describe('projectFileName', () => {
  it('removes characters that are invalid in file names', () => {
    expect(projectFileName('Ana / Marko: 2026?')).toBe('Ana Marko 2026.sdalbum');
    expect(projectFileName('***')).toBe('Untitled.sdalbum');
  });
});
