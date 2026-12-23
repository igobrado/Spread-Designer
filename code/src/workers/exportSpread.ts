/**
 * Renders one spread into its output file(s) (X1–X3) and puts spreads into a PDF (X2, X8): background, then each frame cut from the
 * original photo (never changed, only read), then the renderer's text layer. Kept free of
 * Electron so it can be tested directly.
 */
import { access, mkdir, readFile, rename, rm, writeFile as writeFileBytes } from 'node:fs/promises';
import { dirname } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import sharp, { type OverlayOptions, type Sharp } from 'sharp';
import type { FramePlan, PdfPlan, SpreadPlan } from '@shared/exportProtocol';
import { greyOf } from '@shared/frameLook';
import { strings } from '@shared/strings';

// Several workers run side by side; each one keeps to one thread so they do not compete.
sharp.concurrency(1);
sharp.cache(false);

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
const MM_PER_INCH = 25.4;
const MIN_BUDGET_QUALITY = 50;

interface Layer {
  data: Buffer;
  width: number;
  height: number;
}

/** The frame's pixels as raw sRGB + alpha, exactly `width` × `height`. */
async function frameLayer(frame: FramePlan): Promise<Layer> {
  try {
    await access(frame.path);
  } catch {
    throw new Error(strings.export.missingPhoto(frame.name));
  }
  // `.rotate()` applies the EXIF orientation: `source` is relative to the upright photo.
  const upright = sharp(frame.path, { failOn: 'error', limitInputPixels: false }).rotate();
  const meta = await upright.metadata();
  const pw = meta.autoOrient.width;
  const ph = meta.autoOrient.height;
  const x = Math.max(0, Math.min(pw - 1, Math.round(frame.source.x * pw)));
  const y = Math.max(0, Math.min(ph - 1, Math.round(frame.source.y * ph)));
  const w = Math.max(1, Math.min(pw - x, Math.round(frame.source.w * pw)));
  const h = Math.max(1, Math.min(ph - y, Math.round(frame.source.h * ph)));

  const cover = upright
    .extract({ left: x, top: y, width: w, height: h })
    .resize(frame.coverWidth, frame.coverHeight, { fit: 'fill', kernel: 'lanczos3' })
    .toColourspace('srgb')
    .ensureAlpha();

  if (!frame.rotation) {
    const { data, info } = await cover.raw().toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  }
  // Rotated: turn the cover around its centre, then keep the frame-sized middle (the frame's
  // centre is the cover's centre, as in the editor).
  const covered = await cover.raw().toBuffer({ resolveWithObject: true });
  const turned = await sharp(covered.data, { raw: covered.info })
    .rotate(frame.rotation, { background: TRANSPARENT })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const width = Math.min(frame.width, turned.info.width);
  const height = Math.min(frame.height, turned.info.height);
  const { data, info } = await sharp(turned.data, { raw: turned.info })
    .extract({
      left: Math.round((turned.info.width - width) / 2),
      top: Math.round((turned.info.height - height) / 2),
      width,
      height,
    })
    .resize(frame.width, frame.height, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Black and white, border and rounded corners (E12, T5), drawn as the editor draws them. */
async function withLook(layer: Layer, frame: FramePlan): Promise<Layer> {
  const { data, width, height } = layer;
  if (frame.bw) {
    for (let i = 0; i < data.length; i += 4) {
      const grey = greyOf(data.readUInt8(i), data.readUInt8(i + 1), data.readUInt8(i + 2));
      data.fill(grey, i, i + 3);
    }
  }
  const { border, radius } = frame;
  if (border <= 0 && radius <= 0) return layer;
  const svg = (rect: string): Buffer =>
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${rect}</svg>`);
  const overlays: OverlayOptions[] = [];
  if (border > 0) {
    // A stroke is centred on its path, so the path runs half a border inside the edge.
    overlays.push({
      input: svg(
        `<rect x="${border / 2}" y="${border / 2}" width="${width - border}" height="${height - border}" ` +
          `rx="${Math.max(0, radius - border / 2)}" fill="none" stroke="${frame.borderColor}" stroke-width="${border}"/>`,
      ),
    });
  }
  if (radius > 0) {
    overlays.push({
      input: svg(`<rect width="${width}" height="${height}" rx="${radius}" fill="#fff"/>`),
      blend: 'dest-in',
    });
  }
  const out = await sharp(data, { raw: { width, height, channels: 4 }, limitInputPixels: false })
    .composite(overlays)
    .raw()
    .toBuffer();
  return { data: out, width, height };
}

/** The part of a layer at (left, top) that lies on the canvas, or undefined if none does. */
async function onCanvas(
  layer: Layer,
  left: number,
  top: number,
  canvas: { width: number; height: number },
): Promise<OverlayOptions | undefined> {
  const x0 = Math.max(0, left);
  const y0 = Math.max(0, top);
  const x1 = Math.min(canvas.width, left + layer.width);
  const y1 = Math.min(canvas.height, top + layer.height);
  if (x1 <= x0 || y1 <= y0) return undefined;
  const raw = { width: layer.width, height: layer.height, channels: 4 as const };
  if (x0 === left && y0 === top && x1 - x0 === layer.width && y1 - y0 === layer.height) {
    return { input: layer.data, raw, left, top };
  }
  const data = await sharp(layer.data, { raw })
    .extract({ left: x0 - left, top: y0 - top, width: x1 - x0, height: y1 - y0 })
    .raw()
    .toBuffer();
  return { input: data, raw: { ...raw, width: x1 - x0, height: y1 - y0 }, left: x0, top: y0 };
}

/** Writes via a temp file, so a failed export never leaves a half-written file under the real name. */
async function writeFile(image: Sharp, plan: SpreadPlan, target: string): Promise<void> {
  const tmp = `${target}.${process.pid}.tmp`;
  const out = image.withIccProfile('srgb').withDensity(plan.dpi);
  try {
    if (plan.fileType === 'tiff') {
      const ppmm = plan.dpi / MM_PER_INCH;
      await out.tiff({ compression: 'lzw', xres: ppmm, yres: ppmm, resolutionUnit: 'inch' }).toFile(tmp);
    } else {
      // Full colour detail for the lab; the client's preview is made small instead.
      const full = plan.quality >= 90;
      const encode = (quality: number): Promise<Buffer> =>
        out
          .clone()
          .jpeg({
            quality,
            chromaSubsampling: full ? '4:4:4' : '4:2:0',
            // mozjpeg's trellis and progressive scans: the same quality in fewer bytes.
            mozjpeg: !full,
            progressive: !full,
          })
          .toBuffer();
      let quality = plan.quality;
      let bytes = await encode(quality);
      // A size budget (client PDF): very detailed spreads give up a little quality.
      while (plan.maxBytes && bytes.length > plan.maxBytes && quality > MIN_BUDGET_QUALITY) {
        quality -= 5;
        bytes = await encode(quality);
      }
      await writeFileBytes(tmp, bytes);
    }
    await rename(tmp, target);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}

/** Renders the spread and writes its files; resolves to their paths. */
export async function renderSpread(plan: SpreadPlan): Promise<string[]> {
  const canvas = { width: plan.width, height: plan.height };
  const overlays: OverlayOptions[] = [];
  for (const frame of plan.frames) {
    const part = await onCanvas(
      await withLook(await frameLayer(frame), frame),
      frame.left,
      frame.top,
      canvas,
    );
    if (part) overlays.push(part);
  }
  if (plan.text) overlays.push({ input: Buffer.from(plan.text), left: 0, top: 0 });

  const spread = await sharp({
    create: { ...canvas, channels: 3, background: plan.background },
    limitInputPixels: false,
  })
    .composite(overlays)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const written: string[] = [];
  for (const file of plan.files) {
    await mkdir(dirname(file.path), { recursive: true });
    let image = sharp(spread.data, { raw: spread.info });
    if (file.left !== 0 || file.width !== plan.width) {
      image = image.extract({ left: file.left, top: 0, width: file.width, height: plan.height });
    }
    await writeFile(image, plan, file.path);
    written.push(file.path);
  }
  return written;
}

/** Puts the spreads' JPEGs into one PDF, a page per spread at its real size (X2, X8). */
export async function writePdf(plan: PdfPlan): Promise<string> {
  const doc = await PDFDocument.create();
  doc.setTitle(plan.title);
  doc.setCreator(strings.appName);
  doc.setProducer(strings.appName);
  for (const page of plan.pages) {
    const image = await doc.embedJpg(await readFile(page.image));
    doc
      .addPage([page.widthPt, page.heightPt])
      .drawImage(image, { x: 0, y: 0, width: page.widthPt, height: page.heightPt });
  }
  await mkdir(dirname(plan.path), { recursive: true });
  const tmp = `${plan.path}.${process.pid}.tmp`;
  try {
    await writeFileBytes(tmp, await doc.save());
    await rename(tmp, plan.path);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
  return plan.path;
}
