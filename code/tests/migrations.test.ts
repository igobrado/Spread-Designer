import { describe, expect, it } from 'vitest';
import { migrateProject, ProjectVersionError } from '@shared/migrations';

const v1 = { schemaVersion: 1, id: 'p1', name: 'Ana & Marko', photos: [], spreads: [] };

describe('migrateProject', () => {
  it('returns a current project unchanged', () => {
    expect(migrateProject(v1)).toEqual(v1);
  });

  it('applies each step in order up to the target version', () => {
    const steps = {
      1: (p: Record<string, unknown>) => ({ ...p, added: 'in v2' }),
      2: (p: Record<string, unknown>) => ({ ...p, name: `${String(p['name'])} (v3)` }),
    };
    expect(migrateProject(v1, steps, 3)).toMatchObject({
      schemaVersion: 3,
      added: 'in v2',
      name: 'Ana & Marko (v3)',
    });
  });

  it('refuses files from a newer app and files without a version', () => {
    expect(() => migrateProject({ ...v1, schemaVersion: 2 })).toThrow(/newer version/);
    expect(() => migrateProject({ id: 'x' })).toThrow(ProjectVersionError);
    expect(() => migrateProject(null)).toThrow(ProjectVersionError);
  });

  it('fails clearly when a step is missing', () => {
    expect(() => migrateProject(v1, {}, 2)).toThrow('No migration from schema 1');
  });
});
