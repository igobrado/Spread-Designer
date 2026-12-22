import { describe, expect, it } from 'vitest';
import { secureWebPreferences } from '../src/main/security';

describe('secureWebPreferences', () => {
  it('isolates and sandboxes the renderer', () => {
    expect(secureWebPreferences).toEqual({ contextIsolation: true, sandbox: true, nodeIntegration: false });
  });
});
