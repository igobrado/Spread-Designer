/**
 * Text boxes (T1) and background colours (T2). Text is sized in points and placed in mm, and
 * `textBoxStyle` is the single description of how a box is drawn, used by the editor and by
 * export so both put the text in the same place at the same size.
 */
import type { Project, RectMm, Spread, TextBox } from './model';
import { withSpread } from './spreadEdit';

/** 1 pt = 1/72 inch. */
export const MM_PER_PT = 25.4 / 72;

export const DEFAULT_TEXT: Omit<TextBox, 'id' | 'rect'> = {
  text: 'Text',
  fontFamily: 'Georgia',
  fontSizePt: 24,
  lineHeight: 1.2,
  align: 'center',
  color: '#222222',
};

/** Font stack: the chosen family, then a generic family so missing fonts still show text. */
export const fontStack = (family: string): string => `"${family.replace(/"/g, '')}", serif`;

/**
 * How a text box is drawn, in mm (the editor's stage and export both use 1 unit = 1 mm): the
 * box's rectangle and the text style inside it.
 */
export function textBoxStyle(box: TextBox): {
  left: number;
  top: number;
  width: number;
  height: number;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  textAlign: TextBox['align'];
  color: string;
} {
  return {
    left: box.rect.x,
    top: box.rect.y,
    width: box.rect.w,
    height: box.rect.h,
    fontFamily: fontStack(box.fontFamily),
    fontSize: box.fontSizePt * MM_PER_PT,
    lineHeight: box.lineHeight,
    textAlign: box.align,
    color: box.color,
  };
}

/** A new text box in the middle of the safe zone, on top of everything else. */
export function addTextBox(
  project: Project,
  spreadId: string,
  safe: RectMm,
  id: string = crypto.randomUUID(),
  style: Partial<Omit<TextBox, 'id' | 'rect'>> = {},
): Project {
  return withSpread(project, spreadId, (spread) => {
    const w = Math.min(120, safe.w);
    const h = Math.min(25, safe.h);
    const top = Math.max(0, ...spread.frames.map((f) => f.z ?? 0), ...spread.texts.map((t) => t.z ?? 0));
    const box: TextBox = {
      ...DEFAULT_TEXT,
      ...style,
      id,
      rect: { x: safe.x + (safe.w - w) / 2, y: safe.y + (safe.h - h) / 2, w, h },
      z: top + 1,
    };
    return { ...spread, texts: [...spread.texts, box] };
  });
}

/** Changes a text box (text, style or rectangle). */
export function updateTextBox(
  project: Project,
  spreadId: string,
  textId: string,
  patch: Partial<Omit<TextBox, 'id'>>,
): Project {
  return withSpread(project, spreadId, (spread) => {
    const box = spread.texts.find((t) => t.id === textId);
    if (!box) return spread;
    const next = { ...box, ...patch };
    if (
      (Object.keys(patch) as (keyof typeof patch)[]).every(
        (k) => JSON.stringify(box[k]) === JSON.stringify(next[k]),
      )
    )
      return spread;
    return { ...spread, texts: spread.texts.map((t) => (t.id === textId ? next : t)) };
  });
}

export function removeTextBox(project: Project, spreadId: string, textId: string): Project {
  return withSpread(project, spreadId, (spread) => {
    const texts = spread.texts.filter((t) => t.id !== textId);
    return texts.length === spread.texts.length ? spread : { ...spread, texts };
  });
}

/** Font families used by text in the project that are not in `installed` (T1). */
export function missingFonts(project: Project, installed: ReadonlySet<string>): string[] {
  const used = new Set(project.spreads.flatMap((s) => s.texts.map((t) => t.fontFamily)));
  return [...used].filter((f) => !installed.has(f)).sort();
}

/** Background of one spread (T2); undefined goes back to the project's colour. */
export function setSpreadBackground(project: Project, spreadId: string, color: string | undefined): Project {
  return withSpread(project, spreadId, (spread): Spread => {
    if (spread.background === color) return spread;
    if (color === undefined) {
      const { background: _, ...rest } = spread;
      return rest;
    }
    return { ...spread, background: color };
  });
}

/** Background of every spread that has no colour of its own (T2). */
export function setProjectBackground(project: Project, color: string): Project {
  if (project.settings.background === color) return project;
  return { ...project, settings: { ...project.settings, background: color } };
}

/** `#rrggbb` for 0–255 channels. */
export function toHex(r: number, g: number, b: number): string {
  const h = (v: number): string =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

const escapeXml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The spread's text as an SVG of `width` × `height` px (X1). It draws each box with
 * `textBoxStyle` in mm, like the editor, and the view box scales mm to the export's pixels, so
 * line breaks and positions match the screen. Undefined when the spread has no text.
 */
export function textLayerSvg(
  spread: Pick<Spread, 'texts'>,
  size: { width: number; height: number; widthMm: number; heightMm: number },
): string | undefined {
  if (spread.texts.length === 0) return undefined;
  const boxes = spread.texts
    .map((box, i) => ({ box, i }))
    .sort((a, b) => (a.box.z ?? 0) - (b.box.z ?? 0) || a.i - b.i)
    .map(({ box }) => {
      const s = textBoxStyle(box);
      const style = [
        'position:absolute',
        'margin:0',
        'padding:0',
        'overflow:visible',
        'white-space:pre-wrap',
        'overflow-wrap:break-word',
        `left:${s.left}px`,
        `top:${s.top}px`,
        `width:${s.width}px`,
        `height:${s.height}px`,
        `font-family:${s.fontFamily}`,
        `font-size:${s.fontSize}px`,
        `line-height:${s.lineHeight}`,
        `text-align:${s.textAlign}`,
        `color:${s.color}`,
      ].join(';');
      return `<div style="${escapeXml(style)}">${escapeXml(box.text)}</div>`;
    })
    .join('');
  const { width, height, widthMm, heightMm } = size;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${widthMm} ${heightMm}" preserveAspectRatio="none">` +
    `<foreignObject x="0" y="0" width="${widthMm}" height="${heightMm}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;margin:0;width:${widthMm}px;height:${heightMm}px">` +
    `${boxes}</div></foreignObject></svg>`
  );
}
