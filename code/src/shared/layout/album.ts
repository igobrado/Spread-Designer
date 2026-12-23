/**
 * Auto-design of the whole album (A1, architecture §6.5): photos in capture order are split into
 * spreads, hero photos get a page of their own (A3), and every spread is laid out with
 * layoutSpread. Pure, so it runs in a Web Worker and in tests.
 */
import type { Frame, LayoutNode, Photo, Spread } from '../model';
import { sortPhotos } from '../photoBrowser';
import { photoZone, printedSide, type AlbumEnds } from './pages';
import { layoutSpread, type LayoutPhoto, type SpreadCandidate } from './spread';
import { MAX_PHOTOS_PER_SPREAD } from './topologies';

export interface AutoDesignOptions {
  canvas: { w: number; h: number };
  marginMm: number;
  gapMm: number;
  /** Fold zone either side of the centre; 0 for layflat. */
  gutterZoneMm: number;
  photosPerSpread: { min: number; max: number };
  /** Wanted number of spreads; the nearest count that fits the photos is used. */
  targetSpreads: number;
  /** Spread range of the product, for the warning. */
  productSpreads: { min: number; max: number };
  cameraOffsetsSec?: Record<string, number> | undefined;
  /** Whether the first and last spread use both pages. */
  ends?: AlbumEnds;
}

export type AutoDesignWarning =
  | { kind: 'too-many-spreads'; count: number; max: number }
  | { kind: 'too-few-spreads'; count: number; min: number }
  | { kind: 'target-changed'; target: number; count: number };

export interface AutoDesignResult {
  spreads: Spread[];
  warnings: AutoDesignWarning[];
}

/** A run of photos (indexes into the chronological list) that becomes one spread. */
export interface SpreadPlan {
  start: number;
  end: number;
  /** Hero photo with a page to itself, and on which side. */
  hero?: { index: number; side: 'left' | 'right' } | undefined;
}

/** How many of the first and last spread have one page. */
const onePageSpreads = (ends: AlbumEnds): number =>
  (ends.firstSpreadFull ? 0 : 1) + (ends.lastSpreadFull ? 0 : 1);

/** Photos on one page: next to a hero, or on the first and last spread. */
export function companionMax(max: number): number {
  return Math.max(1, Math.ceil(max / 2));
}

/**
 * Splits `heroes` (one flag per photo, in capture order) into `spreads` runs. A run without a
 * hero holds min…max photos; a hero starts or ends its run, alone on its page, with up to
 * companionMax photos on the other page; two heroes may share a spread, one per page. Unless
 * `ends` says otherwise, the first and last run have one page: up to companionMax photos, or one hero. Runs are kept as even as
 * possible per page. Undefined when the photos cannot fill exactly that many spreads.
 */
export function planSpreads(
  heroes: readonly boolean[],
  spreads: number,
  perSpread: { min: number; max: number },
  ends: AlbumEnds = {},
): SpreadPlan[] | undefined {
  const n = heroes.length;
  if (spreads < 1 || n < spreads) return undefined;
  const max = Math.min(perSpread.max, MAX_PHOTOS_PER_SPREAD);
  const min = Math.min(Math.max(1, perSpread.min), max);
  const companions = companionMax(max);
  // A spread with one page counts as half a spread.
  const ideal = n / Math.max(1, spreads - onePageSpreads(ends) / 2);
  const longest = Math.max(max, companions + 1);

  const heroPrefix = [0];
  for (const h of heroes) heroPrefix.push((heroPrefix.at(-1) ?? 0) + (h ? 1 : 0));

  /** Cost and hero placement of run [i, j), or undefined if not allowed. */
  const run = (
    i: number,
    j: number,
    onePage: boolean,
  ): { cost: number; hero?: SpreadPlan['hero'] } | undefined => {
    const size = j - i;
    const count = (heroPrefix[j] ?? 0) - (heroPrefix[i] ?? 0);
    if (onePage) {
      const fits = count === 0 ? size <= companions : size === 1;
      return fits ? { cost: (size - ideal / 2) ** 2 } : undefined;
    }
    if (count === 0) return size >= min && size <= max ? { cost: (size - ideal) ** 2 } : undefined;
    if (count === 2 && size === 2) return { cost: (size - ideal) ** 2 };
    if (count !== 1 || size > companions + 1) return undefined;
    const heroIdeal = 1 + ideal / 2;
    if (heroes[i]) return { cost: (size - heroIdeal) ** 2, hero: { index: i, side: 'left' } };
    if (heroes[j - 1]) return { cost: (size - heroIdeal) ** 2, hero: { index: j - 1, side: 'right' } };
    return undefined;
  };

  const onePage = (k: number): boolean => printedSide(k - 1, spreads, ends) !== undefined;

  // best[k][i]: cheapest way to put the first i photos into k spreads.
  const best: number[][] = Array.from({ length: spreads + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const from: number[][] = Array.from({ length: spreads + 1 }, () => new Array<number>(n + 1).fill(-1));
  (best[0] as number[])[0] = 0;
  for (let k = 1; k <= spreads; k++) {
    const row = best[k] as number[];
    const prev = best[k - 1] as number[];
    for (let j = 1; j <= n; j++) {
      for (let i = Math.max(0, j - longest); i < j; i++) {
        const before = prev[i] ?? Infinity;
        if (before === Infinity) continue;
        const r = run(i, j, onePage(k));
        if (!r) continue;
        const total = before + r.cost;
        // Strictly smaller keeps the earliest split on ties: the same input gives the same plan.
        if (total < (row[j] ?? Infinity)) {
          row[j] = total;
          (from[k] as number[])[j] = i;
        }
      }
    }
  }
  if ((best[spreads] as number[])[n] === Infinity) return undefined;

  const plans: SpreadPlan[] = [];
  let j = n;
  for (let k = spreads; k > 0; k--) {
    const i = (from[k] as number[])[j] as number;
    plans.unshift({ start: i, end: j, hero: run(i, j, onePage(k))?.hero });
    j = i;
  }
  return plans;
}

/** The feasible spread count closest to the target (ties go to the larger album). */
function chooseCount(
  heroes: readonly boolean[],
  target: number,
  perSpread: { min: number; max: number },
  ends: AlbumEnds,
) {
  const n = heroes.length;
  for (let d = 0; d <= n; d++) {
    for (const count of [target + d, target - d]) {
      if (count < 1 || count > n) continue;
      const plans = planSpreads(heroes, count, perSpread, ends);
      if (plans) return { count, plans };
    }
  }
  return undefined;
}

const toLayoutPhoto = (p: Photo): LayoutPhoto => ({
  id: p.id,
  widthPx: p.widthPx,
  heightPx: p.heightPx,
  faces: p.faces,
  hero: p.hero,
});

/** Frames for a laid-out candidate; returns the frames and a tree that points at them. */
function framesOf(candidate: SpreadCandidate, newId: () => string): { frames: Frame[]; tree: LayoutNode } {
  const frameIdOf = new Map<string, string>();
  const frames: Frame[] = Object.entries(candidate.rects).map(([photoId, rect]) => {
    const id = newId();
    frameIdOf.set(photoId, id);
    return {
      id,
      photoId,
      rect,
      crop: candidate.crops[photoId] ?? { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 },
    };
  });
  const remap = (node: LayoutNode): LayoutNode =>
    node.kind === 'cell'
      ? { kind: 'cell', frameId: frameIdOf.get(node.frameId) ?? node.frameId }
      : { ...node, children: node.children.map(remap) };
  return { frames, tree: remap(candidate.tree) };
}

export function autoDesign(
  photos: readonly Photo[],
  options: AutoDesignOptions,
  newId: () => string = () => crypto.randomUUID(),
): AutoDesignResult {
  const warnings: AutoDesignWarning[] = [];
  if (photos.length === 0) return { spreads: [], warnings };

  const ordered = sortPhotos(photos, 'time', options.cameraOffsetsSec);
  const heroes = ordered.map((p) => Boolean(p.hero));
  const ends = options.ends ?? {};
  const target = Math.max(1, Math.round(options.targetSpreads));
  // If min…max cannot be met exactly (e.g. 30 photos, exactly 4 per spread), allow smaller spreads.
  const chosen =
    chooseCount(heroes, target, options.photosPerSpread, ends) ??
    chooseCount(heroes, target, { min: 1, max: options.photosPerSpread.max }, ends);
  if (!chosen) return { spreads: [], warnings };
  const { count, plans } = chosen;
  if (count !== options.targetSpreads)
    warnings.push({ kind: 'target-changed', target: options.targetSpreads, count });
  if (count > options.productSpreads.max)
    warnings.push({ kind: 'too-many-spreads', count, max: options.productSpreads.max });
  if (count < options.productSpreads.min)
    warnings.push({ kind: 'too-few-spreads', count, min: options.productSpreads.min });

  const zoneFor = (side: 'left' | 'right' | undefined) =>
    photoZone(options.canvas, side, options.marginMm, options.gutterZoneMm);

  const spreads = plans.map((plan, index): Spread => {
    const onlySide = printedSide(index, plans.length, ends);
    const group = ordered.slice(plan.start, plan.end).map(toLayoutPhoto);
    const heroCount = group.filter((p) => p.hero).length;

    if (onlySide || (!plan.hero && heroCount === 0)) {
      const { frames, tree } = framesOf(
        layoutSpread(group, zoneFor(onlySide), {
          gapMm: options.gapMm,
          gutterZoneMm: onlySide ? 0 : options.gutterZoneMm,
          maxCandidates: 1,
        })[0] as SpreadCandidate,
        newId,
      );
      return { id: newId(), mode: 'grid', tree, frames, texts: [] };
    }

    // Pages laid out separately: a hero alone on its page, the rest on the other one.
    const pages: { side: 'left' | 'right'; photos: LayoutPhoto[] }[] = plan.hero
      ? plan.hero.side === 'left'
        ? [
            { side: 'left', photos: group.slice(0, 1) },
            { side: 'right', photos: group.slice(1) },
          ]
        : [
            { side: 'left', photos: group.slice(0, -1) },
            { side: 'right', photos: group.slice(-1) },
          ]
      : [
          { side: 'left', photos: group.slice(0, 1) },
          { side: 'right', photos: group.slice(1) },
        ];
    const frames = pages
      .filter((page) => page.photos.length > 0)
      .flatMap((page) => {
        const best = layoutSpread(page.photos, zoneFor(page.side), {
          gapMm: options.gapMm,
          gutterZoneMm: 0,
          maxCandidates: 1,
        })[0];
        return framesOf(best as SpreadCandidate, newId).frames;
      });
    // Two independent page layouts are not one slicing tree, so the spread starts in free mode.
    return { id: newId(), mode: 'free', frames, texts: [] };
  });

  return { spreads, warnings };
}

/**
 * Suggested spread count for a number of photos: the middle of min…max per spread, within the
 * product. One more than that needs when the first or last spread has only one page.
 */
export function suggestedSpreads(
  photoCount: number,
  perSpread: { min: number; max: number },
  productSpreads: { min: number; max: number },
  ends: AlbumEnds = {},
): number {
  const perSpreadAvg = (perSpread.min + perSpread.max) / 2;
  const wanted = Math.ceil(photoCount / Math.max(1, perSpreadAvg)) + Math.ceil(onePageSpreads(ends) / 2);
  return Math.min(productSpreads.max, Math.max(productSpreads.min, wanted));
}
