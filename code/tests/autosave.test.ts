import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTOSAVE_DELAY_MS, Autosaver } from '@shared/autosave';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('Autosaver (P8)', () => {
  it('saves once, 2 s after the last change', async () => {
    const save = vi.fn(() => Promise.resolve());
    const autosaver = new Autosaver(save);
    autosaver.changed();
    await vi.advanceTimersByTimeAsync(1500);
    autosaver.changed();
    await vi.advanceTimersByTimeAsync(1999);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(AUTOSAVE_DELAY_MS).toBe(2000);
  });

  it('flush saves immediately and only when something changed', async () => {
    const save = vi.fn(() => Promise.resolve());
    const autosaver = new Autosaver(save);
    await autosaver.flush();
    expect(save).not.toHaveBeenCalled();
    autosaver.changed();
    await autosaver.flush();
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('never overlaps saves and saves again for changes made during a save', async () => {
    let release: () => void = () => undefined;
    let active = 0;
    let maxActive = 0;
    const save = vi.fn(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise<void>((r) => (release = r));
      active--;
    });
    const autosaver = new Autosaver(save);
    autosaver.changed();
    const first = autosaver.flush();
    autosaver.changed();
    const second = autosaver.flush();
    release();
    await first;
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    release();
    await second;
    expect(maxActive).toBe(1);
  });

  it('keeps changes pending when a save fails', async () => {
    const save = vi.fn(() => Promise.reject(new Error('disk full')));
    const autosaver = new Autosaver(save);
    autosaver.changed();
    await expect(autosaver.flush()).rejects.toThrow('disk full');
    expect(autosaver.hasPendingChanges).toBe(true);
  });
});
