/**
 * Changing the product or format of a project (L4, architecture §5): grid spreads keep their
 * tree and are fitted to the new zone; free frames and text are scaled proportionally and kept
 * inside the safe zone.
 */
import { getProduct, spreadSizeMm, type LabProfile } from './lab';
import { clampCrop, fitTree, photoZone, printedSide } from './layout';
import type { Frame, Project, RectMm, Spread, TextBox } from './model';
import { photoMap } from './spreadEdit';

/** `rect` scaled by `s` about the origin after moving by (sx, sy), then moved and shrunk into `safe`. */
function scaleInto(rect: RectMm, sx: number, sy: number, s: number, safe: RectMm): RectMm {
  let w = rect.w * s;
  let h = rect.h * s;
  // Keep the centre where it was relative to the spread.
  const cx = (rect.x + rect.w / 2) * sx;
  const cy = (rect.y + rect.h / 2) * sy;
  const fit = Math.min(1, safe.w / w, safe.h / h);
  w *= fit;
  h *= fit;
  const x = Math.min(Math.max(cx - w / 2, safe.x), safe.x + safe.w - w);
  const y = Math.min(Math.max(cy - h / 2, safe.y), safe.y + safe.h - h);
  return { x, y, w, h };
}

export interface FormatChange {
  profile: LabProfile;
  productId: string;
  formatId: string;
}

/**
 * The project in another product or format. Throws if the profile does not have it. The fold
 * zone follows the new binding's default when the binding changes; other settings stay.
 */
export function changeFormat(project: Project, from: LabProfile, to: FormatChange): Project {
  const oldSize = spreadSizeMm(from, project.lab.productId, project.lab.formatId);
  const newSize = spreadSizeMm(to.profile, to.productId, to.formatId);
  const oldProduct = getProduct(from, project.lab.productId);
  const newProduct = getProduct(to.profile, to.productId);
  if (!newProduct) throw new Error(`Product "${to.productId}" not in profile "${to.profile.id}"`);

  const settings =
    oldProduct?.binding === newProduct.binding
      ? project.settings
      : { ...project.settings, gutterZoneMm: to.profile.defaults.gutterZoneMm[newProduct.binding] };
  const { paper, ...lab } = project.lab;
  const keepPaper = paper !== undefined && newProduct.papers.includes(paper);

  const canvas = { w: newSize.width, h: newSize.height };
  const sx = newSize.width / oldSize.width;
  const sy = newSize.height / oldSize.height;
  const scale = Math.min(sx, sy);
  const photos = photoMap(project);

  const recrop = (f: Frame, rect: RectMm): Frame => {
    const photo = f.photoId ? photos.get(f.photoId) : undefined;
    return { ...f, rect, crop: photo ? clampCrop(photo, rect, f.crop) : f.crop };
  };
  const scaleText = (t: TextBox, safe: RectMm): TextBox => ({
    ...t,
    rect: scaleInto(t.rect, sx, sy, scale, safe),
  });

  const spreads = project.spreads.map((spread, index): Spread => {
    const side = printedSide(index, project.spreads.length);
    const zone = photoZone(canvas, side, settings.marginMm, settings.gutterZoneMm);
    const safe = photoZone(canvas, side, settings.safeZoneMm, settings.gutterZoneMm);
    const texts = spread.texts.map((t) => scaleText(t, safe));
    if (spread.mode === 'grid' && spread.tree) {
      const byId = new Map(spread.frames.map((f) => [f.id, f]));
      const aspect = (id: string): number => {
        const f = byId.get(id);
        const p = f?.photoId ? photos.get(f.photoId) : undefined;
        return p ? p.widthPx / p.heightPx : f ? f.rect.w / f.rect.h : 1;
      };
      const fit = fitTree(spread.tree, aspect, zone, settings.gapMm);
      return {
        ...spread,
        tree: fit.tree,
        frames: spread.frames.map((f) => recrop(f, fit.rects[f.id] ?? f.rect)),
        texts,
      };
    }
    return {
      ...spread,
      frames: spread.frames.map((f) => recrop(f, scaleInto(f.rect, sx, sy, scale, safe))),
      texts,
    };
  });

  return {
    ...project,
    lab: {
      ...lab,
      profileId: to.profile.id,
      productId: to.productId,
      formatId: to.formatId,
      ...(keepPaper ? { paper } : {}),
    },
    settings,
    spreads,
  };
}
