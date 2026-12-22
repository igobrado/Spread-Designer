import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { Project } from '@shared/model';
import { createProject } from '@shared/project';
import {
  addTextBox,
  missingFonts,
  MM_PER_PT,
  removeTextBox,
  setProjectBackground,
  setSpreadBackground,
  textBoxStyle,
  toHex,
  updateTextBox,
} from '@shared/text';
import { samplePixel } from '../src/main/samplePixel';
import { cachePaths } from '../src/workers/cachePaths';
import { fraveroProfile, tempDir } from './helpers';

const safe = { x: 8, y: 8, w: 558, h: 200 };

function project(): Project {
  const base = createProject(
    { name: 'T', profile: fraveroProfile(), productId: 'soft-book', formatId: '30x20' },
    'id',
  );
  return { ...base, spreads: [{ id: 's', mode: 'grid', frames: [], texts: [] }] };
}

describe('text boxes (T1)', () => {
  it('adds a box in the middle of the safe zone and draws it in mm', () => {
    let p = addTextBox(project(), 's', safe, 't1');
    const box = p.spreads[0]!.texts[0]!;
    expect(box.rect.x + box.rect.w / 2).toBeCloseTo(287, 6);
    expect(box.rect.y + box.rect.h / 2).toBeCloseTo(108, 6);
    p = updateTextBox(p, 's', 't1', { fontSizePt: 72, text: 'Ana & Marko', fontFamily: 'Didot' });
    const style = textBoxStyle(p.spreads[0]!.texts[0]!);
    expect(style.fontSize).toBeCloseTo(25.4, 6); // 72 pt = 1 inch
    expect(style.left).toBe(box.rect.x);
    expect(style.fontFamily).toBe('"Didot", serif');
    expect(MM_PER_PT * 12).toBeCloseTo(4.2333, 4);
  });

  it('ignores a change to the same value, and removes boxes', () => {
    const p = addTextBox(project(), 's', safe, 't1');
    expect(updateTextBox(p, 's', 't1', { text: 'Text' })).toBe(p);
    expect(removeTextBox(p, 's', 't1').spreads[0]!.texts).toEqual([]);
  });

  it('lists fonts that are used but not installed', () => {
    let p = addTextBox(project(), 's', safe, 't1', { fontFamily: 'Didot' });
    p = addTextBox(p, 's', safe, 't2', { fontFamily: 'Georgia' });
    expect(missingFonts(p, new Set(['Georgia', 'Arial']))).toEqual(['Didot']);
  });
});

describe('background colour (T2)', () => {
  it('a spread colour overrides the project colour until it is cleared', () => {
    let p = setProjectBackground(project(), '#101010');
    p = setSpreadBackground(p, 's', '#abcdef');
    expect(p.spreads[0]!.background).toBe('#abcdef');
    expect(p.settings.background).toBe('#101010');
    p = setSpreadBackground(p, 's', undefined);
    expect('background' in p.spreads[0]!).toBe(false);
    expect(toHex(255, 0, 16.4)).toBe('#ff0010');
  });

  it('the eyedropper reads the preview pixel at the given point', async () => {
    const cacheDir = tempDir();
    const hash = 'b'.repeat(40);
    const preview = cachePaths(cacheDir, hash).preview;
    mkdirSync(dirname(preview), { recursive: true });
    // Left half red, right half blue, as a lossless PNG written under the preview's name.
    const half = { width: 50, height: 40, channels: 3 as const };
    await sharp({
      create: { width: 100, height: 40, channels: 3, background: '#d02020' },
    })
      .composite([{ input: { create: { ...half, background: '#2040d0' } }, left: 50, top: 0 }])
      .png()
      .toFile(preview);
    expect(await samplePixel(cacheDir, hash, 0.2, 0.5)).toBe('#d02020');
    expect(await samplePixel(cacheDir, hash, 0.8, 0.5)).toBe('#2040d0');
    expect(await samplePixel(cacheDir, hash, 1, 1)).toBe('#2040d0');
    expect(await samplePixel(cacheDir, '../etc', 0.5, 0.5)).toBeNull();
    expect(await samplePixel(cacheDir, hash, 2, 0.5)).toBeNull();
  });
});
