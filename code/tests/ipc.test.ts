import { describe, expect, it } from 'vitest';
import { IpcChannel } from '@shared/ipc';

describe('IPC channels', () => {
  it('are unique and namespaced', () => {
    const names = Object.values(IpcChannel);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z]+:[a-z-]+$/);
  });
});
