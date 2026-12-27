import { describe, expect, it } from 'vitest';
import { keepInView, scrollAxis } from '../src/renderer/src/editor/scrollAxis';

describe('scrolling the canvas', () => {
  it('starts along the stronger axis', () => {
    expect(scrollAxis(undefined, 10, 4)).toBe('x');
    expect(scrollAxis(undefined, -4, 10)).toBe('y');
  });

  it('keeps the axis through a slanted swipe and turns only for a clear change', () => {
    expect(scrollAxis('x', 10, 15)).toBe('x');
    expect(scrollAxis('y', 15, 10)).toBe('y');
    expect(scrollAxis('x', 1, 20)).toBe('y');
    expect(scrollAxis('y', -20, 1)).toBe('x');
  });

  it('never lets the spread leave the view', () => {
    expect(keepInView(-50, 200, 500, 32)).toBe(0);
    expect(keepInView(400, 200, 500, 32)).toBe(300);
    expect(keepInView(120, 200, 500, 32)).toBe(120);
    expect(keepInView(90, 800, 500, 32)).toBe(32);
    expect(keepInView(-900, 800, 500, 32)).toBe(-332);
  });
});
