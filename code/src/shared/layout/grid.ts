/**
 * Editing a grid spread (E1–E4, architecture §8): the slicing tree laid out by its stored
 * `ratios`, dividers between children, and crops that always cover their frame.
 */
import type { FrameCrop, LayoutNode, RectMm, ToEdge } from '../model';
import type { AspectOf } from './affine';
import { visibleArea } from './crop';
import { fitTree } from './fit';

/** Smallest frame side a divider may leave. */
export const MIN_CELL_MM = 15;
/** Largest zoom of a photo inside its frame. */
export const MAX_CROP_ZOOM = 10;

/** Path from the root to a node: child indexes. */
export type NodePath = readonly number[];

export interface Divider {
  /** The split whose `ratios` the divider changes. */
  path: NodePath;
  /** Between child `index` and `index + 1`. */
  index: number;
  /** Direction of the split: a 'row' divider is a vertical line and moves along x. */
  dir: 'row' | 'column';
  /** The gap between the two children. */
  rect: RectMm;
}

export interface GridLayout {
  rects: Record<string, RectMm>;
  dividers: Divider[];
}

/** Rectangles from the stored ratios: every split shares its space less the gaps by `ratios`. */
export function layoutByRatios(tree: LayoutNode, box: RectMm, gap: number): GridLayout {
  const rects: Record<string, RectMm> = {};
  const dividers: Divider[] = [];
  const place = (node: LayoutNode, r: RectMm, path: number[]): void => {
    if (node.kind === 'cell') {
      rects[node.frameId] = r;
      return;
    }
    const n = node.children.length;
    const along = node.dir === 'row' ? r.w : r.h;
    const free = along - (n - 1) * gap;
    const total = node.ratios.reduce((s, v) => s + v, 0) || 1;
    let offset = 0;
    node.children.forEach((child, i) => {
      const size = (free * (node.ratios[i] ?? 1 / n)) / total;
      const childRect =
        node.dir === 'row'
          ? { x: r.x + offset, y: r.y, w: size, h: r.h }
          : { x: r.x, y: r.y + offset, w: r.w, h: size };
      place(child, childRect, [...path, i]);
      offset += size;
      if (i < n - 1) {
        dividers.push({
          path,
          index: i,
          dir: node.dir,
          rect:
            node.dir === 'row'
              ? { x: r.x + offset, y: r.y, w: gap, h: r.h }
              : { x: r.x, y: r.y + offset, w: r.w, h: gap },
        });
      }
      offset += gap;
    });
  };
  place(tree, box, []);
  return { rects, dividers };
}

/** Smallest size of a subtree along `dir`, so no frame gets thinner than MIN_CELL_MM. */
function minSize(node: LayoutNode, dir: 'row' | 'column', gap: number): number {
  if (node.kind === 'cell') return MIN_CELL_MM;
  const sizes = node.children.map((c) => minSize(c, dir, gap));
  return node.dir === dir ? sizes.reduce((s, v) => s + v, 0) + (sizes.length - 1) * gap : Math.max(...sizes);
}

function nodeAt(tree: LayoutNode, path: NodePath): LayoutNode | undefined {
  let node: LayoutNode | undefined = tree;
  for (const i of path) node = node?.kind === 'split' ? node.children[i] : undefined;
  return node;
}

/** Rectangle of the node at `path`. */
function rectAt(tree: LayoutNode, box: RectMm, gap: number, path: NodePath): RectMm {
  let node = tree;
  let r = box;
  for (const i of path) {
    if (node.kind !== 'split') break;
    const sub = layoutByRatios(
      { ...node, children: node.children.map((_, k) => ({ kind: 'cell', frameId: String(k) })) },
      r,
      gap,
    );
    r = sub.rects[String(i)] ?? r;
    node = node.children[i] ?? node;
  }
  return r;
}

/** The tree with the node at `path` replaced. */
export function replaceAt(tree: LayoutNode, path: NodePath, next: LayoutNode): LayoutNode {
  if (path.length === 0 || tree.kind !== 'split') return next;
  const [i, ...rest] = path as [number, ...number[]];
  return {
    ...tree,
    children: tree.children.map((c, k) => (k === i ? replaceAt(c, rest, next) : c)),
  };
}

/**
 * Moves the divider between children `index` and `index + 1` of the split at `path` by `delta`
 * mm (E3): those two children change size, the others keep theirs, and neither gets thinner
 * than its frames allow.
 */
export function moveDivider(
  tree: LayoutNode,
  box: RectMm,
  gap: number,
  path: NodePath,
  index: number,
  delta: number,
): LayoutNode {
  const node = nodeAt(tree, path);
  if (node?.kind !== 'split' || index < 0 || index >= node.children.length - 1) return tree;
  const r = rectAt(tree, box, gap, path);
  const n = node.children.length;
  const free = (node.dir === 'row' ? r.w : r.h) - (n - 1) * gap;
  const total = node.ratios.reduce((s, v) => s + v, 0) || 1;
  const sizes = node.children.map((_, i) => (free * (node.ratios[i] ?? 1 / n)) / total);
  const a = sizes[index] as number;
  const b = sizes[index + 1] as number;
  const minA = minSize(node.children[index] as LayoutNode, node.dir, gap);
  const minB = minSize(node.children[index + 1] as LayoutNode, node.dir, gap);
  const d = Math.min(Math.max(delta, minA - a), b - minB);
  if (a + d < minA - 1e-9 || b - d < minB - 1e-9) return tree; // no room either way
  sizes[index] = a + d;
  sizes[index + 1] = b - d;
  return replaceAt(tree, path, { ...node, ratios: sizes.map((s) => s / free) });
}

/** Removes a cell; a split left with one child is replaced by that child. */
export function removeCell(tree: LayoutNode, frameId: string): LayoutNode | undefined {
  if (tree.kind === 'cell') return tree.frameId === frameId ? undefined : tree;
  const kept: { child: LayoutNode; ratio: number }[] = [];
  tree.children.forEach((c, i) => {
    const child = removeCell(c, frameId);
    if (child) kept.push({ child, ratio: tree.ratios[i] ?? 0 });
  });
  if (kept.length === 0) return undefined;
  if (kept.length === 1) return (kept[0] as { child: LayoutNode }).child;
  return { ...tree, children: kept.map((k) => k.child), ratios: kept.map((k) => k.ratio) };
}

/** Swaps two cells' frame ids in the tree. */
export function swapCells(tree: LayoutNode, a: string, b: string): LayoutNode {
  if (tree.kind === 'cell') {
    if (tree.frameId === a) return { kind: 'cell', frameId: b };
    if (tree.frameId === b) return { kind: 'cell', frameId: a };
    return tree;
  }
  return { ...tree, children: tree.children.map((c) => swapCells(c, a, b)) };
}

/** Bounding box of rectangles. */
export function boundsOf(rects: readonly RectMm[]): RectMm | undefined {
  if (rects.length === 0) return undefined;
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const x2 = Math.max(...rects.map((r) => r.x + r.w));
  const y2 = Math.max(...rects.map((r) => r.y + r.h));
  return { x, y, w: x2 - x, h: y2 - y };
}

/**
 * The area of the photo a rotated frame needs: the frame's bounding box in the photo's own axes.
 * Covering it covers the frame at any angle, so rotation never shows an empty corner.
 */
export function coverSize(frame: { w: number; h: number }, rotationDeg: number): { w: number; h: number } {
  const t = (rotationDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(t));
  const s = Math.abs(Math.sin(t));
  return { w: frame.w * c + frame.h * s, h: frame.w * s + frame.h * c };
}

interface PhotoSize {
  widthPx: number;
  heightPx: number;
}

/**
 * The crop moved back to the nearest one that covers the frame (E4): zoom within 1…MAX_CROP_ZOOM,
 * and the centre kept far enough from the photo's edges that no empty space shows.
 */
export function clampCrop(photo: PhotoSize, frame: { w: number; h: number }, crop: FrameCrop): FrameCrop {
  const rotation = Math.max(-180, Math.min(180, crop.rotation));
  const zoom = Math.min(MAX_CROP_ZOOM, Math.max(1, crop.zoom));
  const box = coverSize(frame, rotation);
  const area = visibleArea(photo, box.w / box.h, { zoom, cx: 0.5, cy: 0.5 });
  const clamp = (c: number, visible: number): number =>
    visible >= 1 ? 0.5 : Math.min(1 - visible / 2, Math.max(visible / 2, c));
  return { zoom, cx: clamp(crop.cx, area.w), cy: clamp(crop.cy, area.h), rotation };
}

/**
 * Where the photo goes in its frame, in mm relative to the frame: `width`×`height` image whose
 * point (cx, cy) sits at the frame centre, then rotated about that point. Shared by the editor
 * and export so both show the same crop.
 */
export function photoPlacement(
  photo: PhotoSize,
  frame: { w: number; h: number },
  crop: FrameCrop,
): {
  left: number;
  top: number;
  width: number;
  height: number;
  originX: number;
  originY: number;
  cover: { w: number; h: number };
} {
  const cover = coverSize(frame, crop.rotation);
  const area = visibleArea(photo, cover.w / cover.h, crop);
  const width = cover.w / area.w;
  const height = cover.h / area.h;
  const originX = crop.cx * width;
  const originY = crop.cy * height;
  return { left: frame.w / 2 - originX, top: frame.h / 2 - originY, width, height, originX, originY, cover };
}

/** The paper of one spread: everything a layout needs to know about where photos may go. */
export interface SpreadArea {
  /** The printed pages, to their edge. */
  paper: RectMm;
  /** The printed pages less the margin. */
  inner: RectMm;
  marginMm: number;
  gapMm: number;
  /** Fold zone either side of the centre; 0 for layflat and one-page spreads. */
  gutterZoneMm: number;
}

type Split = Extract<LayoutNode, { kind: 'split' }>;

/** The root of a layout with one part to the page edge: exactly two children. */
export const isTwoPart = (tree: LayoutNode | undefined): tree is Split =>
  tree?.kind === 'split' && tree.children.length === 2;

/** Where the two parts of a mixed layout go: `edge` to the edge of the paper, `rest` inside the margin. */
export function mixedAreas(
  area: SpreadArea,
  dir: 'row' | 'column',
  at: 'first' | 'last',
  share: number,
): { edge: RectMm; rest: RectMm } {
  const { paper, inner } = area;
  const right = (r: RectMm): number => r.x + r.w;
  const bottom = (r: RectMm): number => r.y + r.h;
  if (dir === 'row') {
    const w = paper.w * share;
    const x = at === 'first' ? paper.x : right(paper) - w;
    // Beside a full page the other photos also stay clear of the fold.
    const pad = Math.max(area.marginMm, area.gutterZoneMm);
    const from = at === 'first' ? x + w + pad : inner.x;
    const to = at === 'first' ? right(inner) : x - pad;
    return { edge: { ...paper, x, w }, rest: { ...inner, x: from, w: Math.max(1, to - from) } };
  }
  const h = paper.h * share;
  const y = at === 'first' ? paper.y : bottom(paper) - h;
  const from = at === 'first' ? y + h + area.marginMm : inner.y;
  const to = at === 'first' ? bottom(inner) : y - area.marginMm;
  return { edge: { ...paper, y, h }, rest: { ...inner, y: from, h: Math.max(1, to - from) } };
}

/**
 * A tree fitted to the spread. By default every photo is whole and inside the margin (`fitTree`).
 * With `toEdge` the tree is stretched over the paper: gaps stay equal and the cells get other
 * shapes than their photos, which are then cropped. A mixed one does that with one part only.
 */
export function fitGrid(
  tree: LayoutNode,
  aspectOf: AspectOf,
  area: SpreadArea,
  toEdge: ToEdge | undefined,
): { tree: LayoutNode; rects: Record<string, RectMm> } {
  const gap = area.gapMm;
  const stretch = (node: LayoutNode, box: RectMm) => {
    const fit = fitTree(node, aspectOf, box, gap);
    return { tree: fit.tree, rects: layoutByRatios(fit.tree, box, gap).rects };
  };
  if (toEdge === true) return stretch(tree, area.paper);
  if (!toEdge || !isTwoPart(tree)) return fitTree(tree, aspectOf, area.inner, gap);

  const e = toEdge === 'first' ? 0 : 1;
  const total = (tree.ratios[0] ?? 0) + (tree.ratios[1] ?? 0);
  const share = total > 0 ? (tree.ratios[e] as number) / total : 0.5;
  const areas = mixedAreas(area, tree.dir, toEdge, share);
  const edge = stretch(tree.children[e] as LayoutNode, areas.edge);
  const rest = fitTree(tree.children[1 - e] as LayoutNode, aspectOf, areas.rest, gap);
  return {
    tree: {
      ...tree,
      ratios: e === 0 ? [share, 1 - share] : [1 - share, share],
      children: e === 0 ? [edge.tree, rest.tree] : [rest.tree, edge.tree],
    },
    rects: { ...edge.rects, ...rest.rects },
  };
}
