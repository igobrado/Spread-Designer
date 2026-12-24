/**
 * The layouts offered for a spread: whole photos inside the margin, all photos to the page edge,
 * and mixed ones where some reach the edge and the others stay whole. First with the photos in
 * capture order, then rearranged so other photos get the large places. Same input, same output.
 */
import type { LayoutNode, RectMm, ToEdge } from '../model';
import { visibleArea } from './crop';
import { fitGrid, mixedAreas, type SpreadArea } from './grid';
import {
  layoutSpread,
  renumber,
  scoreFit,
  totalScore,
  type LayoutPhoto,
  type SpreadCandidate,
} from './spread';

export interface LayoutChoices {
  /** Photos in capture order; the first one is what Auto Design picks. */
  inOrder: SpreadCandidate[];
  /** The same photos in another order. */
  rearranged: SpreadCandidate[];
}

/** Layouts of each kind in one row. */
const PER_KIND = 8;
/** Layouts scored of each kind before near-copies are dropped. */
const POOL = 24;
/** A layout to the edge that hides more of some photo than this is not offered. */
const MIN_VISIBLE = 0.5;
/** Rectangles closer than this share of the paper look the same. */
const SAME = 0.03;
/** Up to this many photos every order is tried; above it each photo is moved to the front or end. */
const ALL_ORDERS = 4;
/** Shares of the paper the part at the edge may take. */
const MIN_SHARE = 0.3;
const MAX_SHARE = 0.7;

const aspectOf = (p: LayoutPhoto): number => p.widthPx / p.heightPx;

/** Mixed layouts for photos in this order, best first; `at` limits which end reaches the edge. */
export function mixedLayouts(
  photos: readonly LayoutPhoto[],
  area: SpreadArea,
  at?: 'first' | 'last',
): SpreadCandidate[] {
  const { paper } = area;
  const n = photos.length;
  const twoPages = paper.w > paper.h * 1.2;
  const aspects = photos.map(aspectOf);
  const aspect = (id: string): number => aspects[Number(id)] as number;
  const numbered = photos.map((p, i) => ({ ...p, id: String(i) }));
  const out: SpreadCandidate[] = [];

  for (const end of at ? [at] : (['first', 'last'] as const)) {
    for (let count = 1; count <= Math.min(2, n - 1); count++) {
      const edgePhotos = end === 'first' ? numbered.slice(0, count) : numbered.slice(n - count);
      const restPhotos = end === 'first' ? numbered.slice(count) : numbered.slice(0, n - count);
      const shares: { dir: 'row' | 'column'; share: number }[] = [{ dir: 'row', share: 0.5 }];
      if (count === 1) {
        // The whole photo as high, or as wide, as the paper.
        const a = aspectOf(edgePhotos[0] as LayoutPhoto);
        shares.push({ dir: 'row', share: (paper.h * a) / paper.w });
        shares.push({ dir: 'column', share: paper.w / a / paper.h });
      } else if (!twoPages) continue;

      for (const { dir, share } of shares) {
        if (share < MIN_SHARE || share > MAX_SHARE) continue;
        const areas = mixedAreas(area, dir, end, share);
        const flat = { gapMm: area.gapMm, gutterZoneMm: 0 };
        const edge = layoutSpread(edgePhotos, areas.edge, { ...flat, fill: true, maxCandidates: 1 })[0];
        const rests = layoutSpread(restPhotos, areas.rest, { ...flat, maxCandidates: 3 });
        for (const rest of rests) {
          if (!edge) continue;
          const tree: LayoutNode = {
            kind: 'split',
            dir,
            ratios: end === 'first' ? [share, 1 - share] : [1 - share, share],
            children: end === 'first' ? [edge.tree, rest.tree] : [rest.tree, edge.tree],
          };
          const fit = fitGrid(tree, aspect, area, end);
          const { parts, crops } = scoreFit(fit.rects, photos, paper, area);
          // Paper beside the whole photos, and what the edge hides, are the price of the layout.
          parts.empty = (1 - share) * rest.parts.empty + share * edge.parts.empty;
          // A photo that ends exactly on the fold fills its page; nothing is cut there.
          if (dir === 'row' && share === 0.5) parts.cutsInGutter = 0;
          out.push({
            tree: renumber(fit.tree, photos),
            rects: Object.fromEntries(photos.map((p, i) => [p.id, fit.rects[String(i)] as RectMm])),
            crops,
            score: totalScore(parts),
            parts,
            toEdge: end,
          });
        }
      }
    }
  }
  return out.sort((a, b) => a.score - b.score);
}

/** The best layout with as much of it at the page edge as `toEdge` says. */
export function bestLayout(
  photos: readonly LayoutPhoto[],
  area: SpreadArea,
  toEdge: ToEdge | undefined,
): SpreadCandidate | undefined {
  const mixed = typeof toEdge === 'string' ? mixedLayouts(photos, area, toEdge)[0] : undefined;
  const fill = toEdge === true;
  return (
    mixed ?? layoutSpread(photos, fill ? area.paper : area.inner, { ...area, fill, maxCandidates: 1 })[0]
  );
}

/** Other orders of the photos, the given one left out. */
function otherOrders(photos: readonly LayoutPhoto[]): LayoutPhoto[][] {
  const n = photos.length;
  if (n <= ALL_ORDERS) {
    const walk = (left: readonly LayoutPhoto[]): LayoutPhoto[][] =>
      left.length === 0
        ? [[]]
        : left.flatMap((p, i) => walk([...left.slice(0, i), ...left.slice(i + 1)]).map((r) => [p, ...r]));
    return walk(photos).slice(1); // the first is the given order
  }
  return photos.flatMap((p, i) => {
    const rest = photos.filter((_, k) => k !== i);
    return [...(i > 0 ? [[p, ...rest]] : []), ...(i > 0 && i < n - 1 ? [[...rest, p]] : [])];
  });
}

/** What makes two layouts look alike: the same places, and the same photo in the largest one. */
interface Look {
  rects: RectMm[];
  largest: string | undefined;
}

function lookOf(c: SpreadCandidate): Look {
  const byArea = Object.entries(c.rects).sort(([, a], [, b]) => b.w * b.h - a.w * a.h);
  const [first, second] = byArea.map(([id, r]) => ({ id, size: r.w * r.h }));
  const clear = first && (!second || first.size > second.size * 1.05);
  return {
    rects: Object.values(c.rects).sort((a, b) => Math.round(a.x - b.x) || a.y - b.y),
    largest: clear ? first.id : undefined,
  };
}

function alike(a: Look, b: Look, paper: RectMm): boolean {
  const near = (x: number, y: number, size: number): boolean => Math.abs(x - y) < SAME * size;
  return (
    a.largest === b.largest &&
    a.rects.every((r, i) => {
      const s = b.rects[i] as RectMm;
      return (
        near(r.x, s.x, paper.w) &&
        near(r.w, s.w, paper.w) &&
        near(r.y, s.y, paper.h) &&
        near(r.h, s.h, paper.h)
      );
    })
  );
}

export function layoutChoices(photos: readonly LayoutPhoto[], area: SpreadArea): LayoutChoices {
  if (photos.length === 0) return { inOrder: [], rearranged: [] };
  const { paper, inner } = area;
  const kindsFor = (order: readonly LayoutPhoto[], max: number): SpreadCandidate[][] => [
    layoutSpread(order, inner, { ...area, maxCandidates: max }),
    mixedLayouts(order, area),
    layoutSpread(order, paper, { ...area, fill: true, maxCandidates: max }),
  ];
  const inOrder = kindsFor(photos, POOL);
  // A face in the fold is never offered when some layout avoids it.
  const faces = inOrder[0]?.[0]?.parts.facesInGutter ?? 0;
  const byId = new Map(photos.map((p) => [p.id, p]));
  const usable = (c: SpreadCandidate): boolean =>
    c.parts.facesInGutter <= faces &&
    Object.entries(c.rects).every(([id, r]) => {
      const photo = byId.get(id) as LayoutPhoto;
      const v = visibleArea(photo, r.w / r.h, c.crops[id] ?? { zoom: 1, cx: 0.5, cy: 0.5 });
      return v.w * v.h >= MIN_VISIBLE;
    });

  const seen: Look[] = [];
  /** The best of each kind that do not look like one already taken, the kinds taking turns. */
  const row = (kinds: SpreadCandidate[][]): SpreadCandidate[] => {
    const picked = kinds.map((kind) => {
      const out: SpreadCandidate[] = [];
      for (const c of kind) {
        if (out.length === PER_KIND) break;
        if (!usable(c)) continue;
        const look = lookOf(c);
        if (seen.some((s) => alike(s, look, paper))) continue;
        seen.push(look);
        out.push(c);
      }
      return out;
    });
    return Array.from({ length: PER_KIND }, (_, i) => picked.flatMap((k) => k[i] ?? [])).flat();
  };

  const first = row(inOrder);
  const pools: SpreadCandidate[][] = [[], [], []];
  for (const order of otherOrders(photos)) {
    kindsFor(order, PER_KIND).forEach((kind, i) => pools[i]?.push(...kind));
  }
  for (const pool of pools) pool.sort((a, b) => a.score - b.score);
  return { inOrder: first, rearranged: row(pools) };
}
