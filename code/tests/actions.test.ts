import { describe, expect, it } from 'vitest';
import { actions, formatAccelerator } from '@shared/actions';
import { strings } from '@shared/strings';

describe('action registry (E11)', () => {
  it('has a label for every action and no duplicate ids or shortcuts', () => {
    const ids = actions.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(strings.actions[id]).toBeTruthy();
    const keys = actions.flatMap((a) => (a.accelerator ? [a.accelerator] : []));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('formats accelerators per platform', () => {
    expect(formatAccelerator('CmdOrCtrl+/', 'darwin')).toBe('⌘/');
    expect(formatAccelerator('CmdOrCtrl+/', 'win32')).toBe('Ctrl+/');
    expect(formatAccelerator('CmdOrCtrl+Shift+E', 'darwin')).toBe('⌘⇧E');
    expect(formatAccelerator('F7', 'win32')).toBe('F7');
  });
});
