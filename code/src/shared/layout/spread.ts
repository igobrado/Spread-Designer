/**
 * Choosing a spread layout (architecture §6.3–6.4): every topology is fitted to the zone and
 * scored; the best is the layout and the next ones are its variants (A4). Same input, same output.
 */
import type { FaceBox, FrameCrop, LayoutNode, RectMm } from '../model';
import { affineOf, widthAt } from './affine';
import { cropForCell, cropFraction, visibleArea } from './crop';
import { fitTree, MAX_CROP } from './fit';
import { topologies } from './topologies';

export interface LayoutPhoto {
  id: string;
  widthPx: number;
  heightPx: number;
  faces: readonly FaceBox[];
  hero?: boolean | undefined;
}

export interface SpreadOptions {
  gapMm: number;
  /** Half-width of the fold zone around the zone's centre; 0 for layflat (no fold penalty). */
  gutterZoneMm: number;
  /** How many candidates to return (layout plus variants). Default 12. */
  maxCandidates?: number;
}

export interface ScoreParts {
  crop: number;
  facesCut: number;
  empty: number;
  facesInGutter: number;
  cutsInGutter: number;
  heroNotLargest: number;
  balance: number;
  smallCells: number;
}

export interface SpreadCandidate {
  /** Tree whose cells' frame ids are the photo ids. */
  tree: LayoutNode;
  rects: Record<string, RectMm>;
  crops: Record<string, FrameCrop>;
  /** Lower is better. */
  score: number;
  parts: ScoreParts;
}

/**
 * Weights. A face in the fold and a hero photo that is not the largest are worth more than all
 * other terms together, so they are avoided whenever some candidate can avoid them.
 */
const WEIGHT: Record<keyof ScoreParts, number> = {
  facesInGutter: 1000,
  heroNotLargest: 100,
  crop: 4,
  facesCut: 2,
  empty: 6,
  cutsInGutter: 1,
  balance: 1,
  smallCells: 10,
};

/** Topologies fully scored after the quick fill estimate (all of them below this count). */
const SHORTLIST = 300;
/** A cell smaller than this share of the average cell looks lost. */
const SMALL_CELL = 0.35;
/** Share of a face that must stay visible not to count as cut. */
const FACE_VISIBLE = 0.95;

const aspectOfPhoto = (p: LayoutPhoto): number => p.widthPx / p.heightPx;

function overlap(a1: number, a2: number, b1: number, b2: number): number {
  return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
}

/** Depth of each leaf in each library tree, by leaf number; computed once per tree. */
const leafDepths = new WeakMap<LayoutNode, number[]>();
function depthsOf(tree: LayoutNode): number[] {
  let depths = leafDepths.get(tree);
  if (!depths) {
    const out: number[] = [];
    const walk = (node: LayoutNode, depth: number): void => {
      if (node.kind === 'cell') out[Number(node.frameId)] = depth;
      else for (const c of node.children) walk(c, depth + 1);
    };
    walk(tree, 0);
    depths = out;
    leafDepths.set(tree, depths);
  }
  return depths;
}

/** Fill mismatch the crop limit cannot absorb, as a log ratio. */
const CROP_SLACK = -Math.log(1 - MAX_CROP);

/** Cheap ranking before the full fit: how far the tree is from filling the zone, and hero depth. */
function quickScore(
  tree: LayoutNode,
  aspects: readonly number[],
  heroes: readonly number[],
  zone: RectMm,
  gap: number,
): number {
  const natural = widthAt(
    affineOf(tree, (id) => aspects[Number(id)] as number, gap),
    zone.h,
  );
  const mismatch = Math.abs(Math.log(natural / zone.w));
  let estimate = mismatch + 4 * Math.max(0, mismatch - CROP_SLACK);
  const depths = depthsOf(tree);
  for (const h of heroes) estimate += 0.5 * (depths[h] ?? 0);
  return estimate;
}

function renumber(node: LayoutNode, photos: readonly LayoutPhoto[]): LayoutNode {
  if (node.kind === 'cell')
    return { kind: 'cell', frameId: (photos[Number(node.frameId)] as LayoutPhoto).id };
  return { ...node, children: node.children.map((c) => renumber(c, photos)) };
}

function scoreFit(
  rects: Record<string, RectMm>,
  photos: readonly LayoutPhoto[],
  zone: RectMm,
  options: SpreadOptions,
): { parts: ScoreParts; crops: Record<string, FrameCrop> } {
  const parts: ScoreParts = {
    crop: 0,
    facesCut: 0,
    empty: 0,
    facesInGutter: 0,
    cutsInGutter: 0,
    heroNotLargest: 0,
    balance: 0,
    smallCells: 0,
  };
  const crops: Record<string, FrameCrop> = {};
  const centre = zone.x + zone.w / 2;
  const g1 = centre - options.gutterZoneMm;
  const g2 = centre + options.gutterZoneMm;
  const fold = options.gutterZoneMm > 0;
  const tolerance = 0.01;

  let area = 0;
  let left = 0;
  let maxArea = 0;
  const areas: number[] = [];
  photos.forEach((photo, i) => {
    const r = rects[String(i)] as RectMm;
    const cellAspect = r.w / r.h;
    const crop = cropForCell(photo, cellAspect);
    crops[photo.id] = crop;
    parts.crop += cropFraction(aspectOfPhoto(photo), cellAspect);

    const visible = visibleArea(photo, cellAspect, crop);
    for (const f of photo.faces) {
      const shown =
        (overlap(f.x, f.x + f.w, visible.x, visible.x + visible.w) *
          overlap(f.y, f.y + f.h, visible.y, visible.y + visible.h)) /
        (f.w * f.h);
      if (shown < FACE_VISIBLE) parts.facesCut++;
      if (fold && shown > 0) {
        // Face position on the spread in mm.
        const x1 = r.x + ((Math.max(f.x, visible.x) - visible.x) / visible.w) * r.w;
        const x2 = r.x + ((Math.min(f.x + f.w, visible.x + visible.w) - visible.x) / visible.w) * r.w;
        if (overlap(x1, x2, g1, g2) > 0) parts.facesInGutter++;
      }
    }
    if (fold) {
      for (const edge of [r.x, r.x + r.w]) {
        if (edge > g1 + tolerance && edge < g2 - tolerance) parts.cutsInGutter++;
      }
    }

    const a = r.w * r.h;
    areas.push(a);
    area += a;
    left += overlap(r.x, r.x + r.w, zone.x, centre) * r.h;
    maxArea = Math.max(maxArea, a);
  });

  parts.crop /= photos.length;
  // Gaps count as used space: only the area outside the fitted layout is empty.
  const xs = Object.values(rects);
  const boxW = Math.max(...xs.map((r) => r.x + r.w)) - Math.min(...xs.map((r) => r.x));
  const boxH = Math.max(...xs.map((r) => r.y + r.h)) - Math.min(...xs.map((r) => r.y));
  parts.empty = Math.max(0, 1 - (boxW * boxH) / (zone.w * zone.h));
  parts.balance = Math.abs(2 * left - area) / area;
  const mean = area / photos.length;
  for (const a of areas) if (a < SMALL_CELL * mean) parts.smallCells += SMALL_CELL - a / mean;
  photos.forEach((photo, i) => {
    const a = areas[i] as number;
    if (photo.hero && a < maxArea * 0.999) parts.heroNotLargest += 1 + (1 - a / maxArea);
  });
  return { parts, crops };
}

/** Layouts for one spread, best first. `photos` are in album order (chronology). */
export function layoutSpread(
  photos: readonly LayoutPhoto[],
  zone: RectMm,
  options: SpreadOptions,
): SpreadCandidate[] {
  const library = topologies(photos.length);
  const gap = options.gapMm;
  const aspects = photos.map(aspectOfPhoto);
  const heroes = photos.flatMap((p, i) => (p.hero ? [i] : []));
  const aspect = (id: string): number => aspects[Number(id)] as number;

  let shortlist = library.map((tree, index) => ({ tree, index }));
  if (shortlist.length > SHORTLIST) {
    shortlist = shortlist
      .map((c) => ({ ...c, quick: quickScore(c.tree, aspects, heroes, zone, gap) }))
      .sort((a, b) => a.quick - b.quick || a.index - b.index)
      .slice(0, SHORTLIST);
  }

  const scored = shortlist.map(({ tree, index }) => {
    const fit = fitTree(tree, aspect, zone, gap);
    const { parts, crops } = scoreFit(fit.rects, photos, zone, options);
    const score = (Object.keys(WEIGHT) as (keyof ScoreParts)[]).reduce((s, k) => s + WEIGHT[k] * parts[k], 0);
    return { fit, parts, crops, score, index };
  });
  scored.sort((a, b) => a.score - b.score || a.index - b.index);

  return scored.slice(0, options.maxCandidates ?? 12).map(({ fit, parts, crops, score }) => ({
    tree: renumber(fit.tree, photos),
    rects: Object.fromEntries(photos.map((p, i) => [p.id, fit.rects[String(i)] as RectMm])),
    crops,
    score,
    parts,
  }));
}
