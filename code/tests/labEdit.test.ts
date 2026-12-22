import { describe, expect, it } from 'vitest';
import { validateLabProfile } from '@shared/lab';
import { draftFromProfile, EMPTY_DRAFT, profileFromDraft, slug } from '@shared/labEdit';
import { loadLabProfiles, saveUserProfile } from '../src/main/labProfiles';
import { fraveroProfile, tempDir } from './helpers';

const draft = {
  lab: 'Foto Studio Zagreb',
  dpi: 300,
  marginMm: 10,
  safeZoneMm: 8,
  gutterZoneMm: 10,
  products: [
    {
      name: 'Layflat Album',
      binding: 'layflat' as const,
      minSpreads: 10,
      maxSpreads: 40,
      formats: [
        { name: '30x20', widthMm: 606, heightMm: 206 },
        { name: '30x20', widthMm: 610, heightMm: 210 },
      ],
    },
  ],
};

describe('own lab profile (L3)', () => {
  it('a profile from the editor passes the same validation as the built-in ones', () => {
    const profile = profileFromDraft(draft);
    expect(profile.id).toBe('user-foto-studio-zagreb');
    expect(profile.products[0]!.formats.map((f) => f.id)).toEqual(['30x20', '30x20-2']);
    expect(profile.products[0]!.formats[0]!.spreadPx).toEqual([7157, 2433]);
    expect(validateLabProfile(profile).ok).toBe(true);
    // The built-in profile survives a round trip through the editor's draft.
    const again = profileFromDraft(draftFromProfile(fraveroProfile()));
    expect(validateLabProfile(again).ok).toBe(true);
  });

  it('the editor gets the same errors as a broken built-in file', () => {
    const bad = profileFromDraft({
      ...draft,
      products: [{ ...draft.products[0]!, minSpreads: 50, maxSpreads: 10 }],
    });
    const result = validateLabProfile(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('products[0].spreads: min is greater than max');
    expect(validateLabProfile(profileFromDraft(EMPTY_DRAFT)).ok).toBe(false);
    expect(slug('Čestitka Ž 20×20')).toBe('cestitka-z-20-20');
  });

  it('saves only valid user profiles, and they load next to the built-in ones', async () => {
    const dir = tempDir();
    const saved = await saveUserProfile(dir, profileFromDraft(draft));
    expect(saved).toEqual({ ok: true, id: 'user-foto-studio-zagreb' });
    const refused = await saveUserProfile(dir, { ...profileFromDraft(draft), dpi: -1 });
    expect(refused.ok).toBe(false);
    const builtinId = await saveUserProfile(dir, fraveroProfile());
    expect(builtinId.ok).toBe(false);
    const { profiles, errors } = await loadLabProfiles({ builtin: tempDir(), user: dir });
    expect(errors).toEqual([]);
    expect(profiles.map((p) => p.id)).toEqual(['user-foto-studio-zagreb']);
  });
});
