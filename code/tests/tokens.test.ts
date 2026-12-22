import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const rendererDir = resolve(__dirname, '../src/renderer/src');
const TOKENS = 'tokens.css';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

const styleFiles = files(rendererDir).filter((f) => /\.(css|tsx?)$/.test(f) && !f.endsWith(TOKENS));

describe('design tokens (G2)', () => {
  it('no raw colours outside tokens.css', () => {
    for (const file of styleFiles) {
      const text = readFileSync(file, 'utf-8');
      expect(text.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi), file).toBeNull();
    }
  });

  it('no pixel sizes outside tokens.css', () => {
    for (const file of styleFiles) {
      const text = readFileSync(file, 'utf-8');
      expect(text.match(/\b\d+(\.\d+)?px\b/g), file).toBeNull();
    }
  });

  it('every var() used in CSS is defined in tokens.css', () => {
    const tokens = readFileSync(join(rendererDir, 'styles', TOKENS), 'utf-8');
    const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    for (const file of styleFiles.filter((f) => f.endsWith('.css'))) {
      const used = [...readFileSync(file, 'utf-8').matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]);
      for (const name of used) expect(defined.has(name), `${name} in ${file}`).toBe(true);
    }
  });
});
