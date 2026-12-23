/** Drawn wedding pictures for the README, so no client's photo is ever published. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

interface Palette {
  sky: [string, string];
  far: string;
  near: string;
  accent: string;
  soft: string;
}

const PALETTES: Palette[] = [
  { sky: ['#f6c28b', '#e8857a'], far: '#b8677a', near: '#5b3a55', accent: '#fff1dc', soft: '#f3a6a0' },
  { sky: ['#cfe3ea', '#8fb6c9'], far: '#6d97a3', near: '#2f5560', accent: '#ffffff', soft: '#e9c9b8' },
  { sky: ['#efe6d5', '#d8c3a0'], far: '#a9a880', near: '#5f6b4a', accent: '#fffaf0', soft: '#d99a86' },
  { sky: ['#3b3a63', '#8a5a86'], far: '#4d3f6b', near: '#1f1d38', accent: '#ffe3a8', soft: '#e58fa0' },
];

type Scene = (w: number, h: number, p: Palette) => string;

const circle = (x: number, y: number, r: number, fill: string, extra = ''): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;

const flower = (x: number, y: number, r: number, fill: string, middle: string): string =>
  [0, 72, 144, 216, 288]
    .map((a) => {
      const t = (a * Math.PI) / 180;
      return circle(x + Math.cos(t) * r * 0.6, y + Math.sin(t) * r * 0.6, r * 0.55, fill, 'opacity="0.92"');
    })
    .join('') + circle(x, y, r * 0.3, middle);

/** Two people from behind, `s` high, standing at (x, y). */
const couple = (x: number, y: number, s: number, suit: string, dress: string): string => `
  <g transform="translate(${x} ${y}) scale(${s / 100})">
    <circle cx="-13" cy="-91" r="8" fill="${suit}"/>
    <path d="M-26-78Q-13-86 0-78L-1-40-4 0H-12L-13-36-15 0H-23L-25-40Z" fill="${suit}"/>
    <circle cx="11" cy="-84" r="7.5" fill="${suit}"/><circle cx="14" cy="-91" r="4.5" fill="${suit}"/>
    <path d="M3-74Q11-79 19-74L17-50Q24-20 36 0H-8Q2-24 5-50Z" fill="${dress}"/>
  </g>`;

const hills: Scene = (w, h, p) => `
  ${circle(w * 0.68, h * 0.42, h * 0.11, p.accent, 'opacity="0.9"')}
  <path d="M0 ${h * 0.62}Q${w * 0.25} ${h * 0.4} ${w * 0.5} ${h * 0.6}T${w} ${h * 0.52}V${h}H0Z" fill="${p.far}"/>
  <path d="M0 ${h * 0.8}Q${w * 0.35} ${h * 0.66} ${w * 0.65} ${h * 0.8}T${w} ${h * 0.76}V${h}H0Z" fill="${p.near}"/>`;

const SCENES: Record<string, Scene> = {
  couple: (w, h, p) => hills(w, h, p) + couple(w * 0.42, h * 0.88, h * 0.5, '#241c2b', p.accent),
  rings: (w, h, p) => {
    const r = Math.min(w, h) * 0.2;
    const ring = (x: number, y: number): string =>
      `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#d9a441" stroke-width="${r * 0.2}"/>
       <circle cx="${x}" cy="${y}" r="${r * 1.04}" fill="none" stroke="#f8dc98" stroke-width="${r * 0.05}"/>`;
    return `<rect width="${w}" height="${h}" fill="${p.soft}" opacity="0.55"/>
      <ellipse cx="${w / 2}" cy="${h * 0.74}" rx="${r * 2.3}" ry="${r * 0.3}" fill="${p.near}" opacity="0.25"/>
      ${ring(w / 2 - r * 0.7, h * 0.52)}${ring(w / 2 + r * 0.7, h * 0.52)}
      ${circle(w / 2 + r * 0.7, h * 0.52 - r * 1.15, r * 0.2, '#ffffff')}`;
  },
  bouquet: (w, h, p) => {
    const s = Math.min(w, h);
    const at: [number, number, number][] = [
      [0, -0.02, 0.15],
      [-0.17, 0.02, 0.12],
      [0.17, 0.02, 0.12],
      [-0.09, -0.17, 0.12],
      [0.1, -0.17, 0.12],
      [-0.24, -0.12, 0.09],
      [0.25, -0.11, 0.09],
      [0, -0.28, 0.09],
      [-0.08, 0.13, 0.1],
      [0.09, 0.13, 0.1],
    ];
    const cx = w / 2;
    const cy = h * 0.46;
    return `<path d="M${cx - s * 0.1} ${cy}L${cx - s * 0.05} ${cy + s * 0.46}H${cx + s * 0.05}L${cx + s * 0.1} ${cy}Z" fill="${p.near}"/>
      <ellipse cx="${cx}" cy="${cy - s * 0.05}" rx="${s * 0.36}" ry="${s * 0.29}" fill="${p.far}"/>
      ${at.map(([x, y, r], i) => flower(cx + x * s, cy + y * s, r * s, i % 3 ? p.accent : p.soft, '#d9a441')).join('')}
      <rect x="${cx - s * 0.075}" y="${cy + s * 0.26}" width="${s * 0.15}" height="${s * 0.06}" rx="${s * 0.02}" fill="${p.accent}"/>`;
  },
  cake: (w, h, p) => {
    const s = Math.min(w, h);
    const x = w / 2;
    const base = h * 0.84;
    const tier = (tw: number, y: number): string =>
      `<rect x="${x - (tw * s) / 2}" y="${base - y * s}" width="${tw * s}" height="${s * 0.17}" rx="${s * 0.015}" fill="${p.accent}"/>
       <rect x="${x - (tw * s) / 2}" y="${base - y * s + s * 0.135}" width="${tw * s}" height="${s * 0.02}" fill="${p.soft}"/>`;
    return `<rect y="${base}" width="${w}" height="${h - base}" fill="${p.near}"/>
      ${tier(0.5, 0.17)}${tier(0.36, 0.34)}${tier(0.22, 0.51)}
      ${flower(x, base - s * 0.55, s * 0.07, p.soft, '#d9a441')}${flower(x - s * 0.17, base - s * 0.2, s * 0.05, p.soft, '#d9a441')}
      ${flower(x + s * 0.14, base - s * 0.37, s * 0.045, p.soft, '#d9a441')}`;
  },
  toast: (w, h, p) => {
    const s = Math.min(w, h);
    const glass = (
      x: number,
      tilt: number,
    ): string => `<g transform="translate(${x} ${h * 0.5}) rotate(${tilt}) scale(${s / 100})">
      <path d="M-8-32H8Q10-6 0 0Q-10-6-8-32Z" fill="#ffffff" opacity="0.45"/>
      <path d="M-8.6-20H8.6Q8-4 0-1Q-8-4-8.6-20Z" fill="#f2c55c"/>
      <path d="M-0.8 0H0.8V26H9V28H-9V26H-0.8Z" fill="#ffffff" opacity="0.8"/></g>`;
    const lights = Array.from({ length: 9 }, (_, i) =>
      circle(
        w * (0.06 + i * 0.11),
        h * (0.14 + 0.1 * Math.sin(i * 2.1)),
        s * (0.03 + 0.014 * (i % 3)),
        p.accent,
        'opacity="0.45"',
      ),
    ).join('');
    return `${lights}${glass(w / 2 - s * 0.13, 10)}${glass(w / 2 + s * 0.13, -10)}`;
  },
  arch: (w, h, p) => {
    const s = Math.min(w, h);
    const x = w / 2;
    const r = s * 0.29;
    const y = h * 0.5;
    const blooms = Array.from({ length: 13 }, (_, i) => {
      const t = Math.PI * (1 + i / 12);
      return flower(x + Math.cos(t) * r, y + Math.sin(t) * r, s * 0.05, i % 2 ? p.accent : p.soft, '#d9a441');
    }).join('');
    return `<rect y="${h * 0.84}" width="${w}" height="${h * 0.16}" fill="${p.far}"/>
      <path d="M${x - r} ${h * 0.88}V${y}A${r} ${r} 0 0 1 ${x + r} ${y}V${h * 0.88}" fill="none" stroke="${p.near}" stroke-width="${s * 0.022}"/>
      ${blooms}${couple(x, h * 0.9, s * 0.42, '#241c2b', p.accent)}`;
  },
  dance: (w, h, p) => {
    const bulbs = Array.from({ length: 12 }, (_, i) => {
      const t = i / 11;
      return circle(w * t, h * (0.12 + 0.36 * t * (1 - t)), h * 0.016, p.accent);
    }).join('');
    return `<path d="M0 ${h * 0.12}Q${w / 2} ${h * 0.3} ${w} ${h * 0.12}" fill="none" stroke="${p.near}" stroke-width="${h * 0.004}"/>${bulbs}
      <ellipse cx="${w / 2}" cy="${h * 0.9}" rx="${w * 0.4}" ry="${h * 0.07}" fill="${p.accent}" opacity="0.3"/>
      ${couple(w / 2, h * 0.9, h * 0.52, '#1d1826', p.accent)}`;
  },
  hills,
};

const ORDER = ['hills', 'bouquet', 'rings', 'arch', 'couple', 'toast', 'cake', 'dance'];
const PORTRAIT = new Set(['bouquet', 'arch', 'cake']);

export const PHOTO_COUNT = PALETTES.length * ORDER.length;

/** The pictures in four lights, taken two minutes apart, big enough to print a full page. */
export async function makeWeddingPhotos(dir: string): Promise<void> {
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const palette of PALETTES) {
    for (const name of ORDER) {
      const [w, h] = PORTRAIT.has(name) ? [2400, 3600] : [3600, 2400];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
        <defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${palette.sky[0]}"/><stop offset="1" stop-color="${palette.sky[1]}"/></linearGradient></defs>
        <rect width="${w}" height="${h}" fill="url(#g)"/>${SCENES[name]!(w, h, palette)}</svg>`;
      const time = `${String(14 + Math.floor((n * 2) / 60)).padStart(2, '0')}:${String((n * 2) % 60).padStart(2, '0')}:00`;
      await sharp(Buffer.from(svg))
        .withExif({ IFD0: { Make: 'Demo' }, IFD2: { DateTimeOriginal: `2026:06:20 ${time}` } })
        .jpeg({ quality: 88 })
        .toFile(join(dir, `Wedding-${String(n + 1).padStart(3, '0')}.jpg`));
      n += 1;
    }
  }
}
