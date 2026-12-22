/**
 * Fitting a slicing tree into a zone (architecture §6.2): cell aspects are stretched together,
 * within the crop limit, until the tree fills the zone; then sizes are pushed down to the cells.
 */
import type { LayoutNode, RectMm } from '../model';
import { affineOf, heightAt, widthAt, type AspectOf } from './affine';

/** Largest share of a photo's width or height that a cell may cut off. */
export const MAX_CROP = 0.15;

export interface FitResult {
  /** Cell rectangles in mm, by frame id. */
  rects: Record<string, RectMm>;
  /** The same tree with `ratios` set from the computed sizes. */
  tree: LayoutNode;
  /** Common factor applied to every cell aspect (1 = no crop needed). */
  stretch: number;
  /** True when the tree fills the zone completely; otherwise it is centred with empty space. */
  filled: boolean;
}

/** Zone for photos: the canvas minus the margin on every side. */
export function zoneOf(canvas: { w: number; h: number }, margin: number): RectMm {
  return { x: margin, y: margin, w: canvas.w - 2 * margin, h: canvas.h - 2 * margin };
}

/** 30 halvings of a ±15 % range leave an error far below a micrometre. */
const BISECT_STEPS = 30;

export function fitTree(
  tree: LayoutNode,
  aspectOf: AspectOf,
  zone: RectMm,
  gap: number,
  maxCrop = MAX_CROP,
): FitResult {
  const lo = 1 - maxCrop;
  const hi = 1 / (1 - maxCrop);
  const widthFor = (s: number): number =>
    widthAt(
      affineOf(tree, (id) => aspectOf(id) * s, gap),
      zone.h,
    );

  // Width at the zone's height grows with the stretch; find the stretch that matches the zone.
  let stretch: number;
  if (widthFor(hi) < zone.w) stretch = hi;
  else if (widthFor(lo) > zone.w) stretch = lo;
  else {
    let a = lo;
    let b = hi;
    for (let i = 0; i < BISECT_STEPS; i++) {
      const mid = (a + b) / 2;
      if (widthFor(mid) < zone.w) a = mid;
      else b = mid;
    }
    stretch = (a + b) / 2;
  }

  const aspect: AspectOf = (id) => aspectOf(id) * stretch;
  const root = affineOf(tree, aspect, gap);
  let w = widthAt(root, zone.h);
  let h = zone.h;
  if (w > zone.w) {
    w = zone.w;
    h = heightAt(root, w);
  }
  const filled = Math.abs(w - zone.w) < 0.01 && Math.abs(h - zone.h) < 0.01;
  const box = { x: zone.x + (zone.w - w) / 2, y: zone.y + (zone.h - h) / 2, w, h };

  const rects: Record<string, RectMm> = {};
  const place = (node: LayoutNode, r: RectMm): LayoutNode => {
    if (node.kind === 'cell') {
      rects[node.frameId] = r;
      return node;
    }
    const parts = node.children.map((c) => affineOf(c, aspect, gap));
    const sizes = node.dir === 'row' ? parts.map((p) => widthAt(p, r.h)) : parts.map((p) => heightAt(p, r.w));
    const total = sizes.reduce((s, v) => s + v, 0);
    let offset = 0;
    const children = node.children.map((child, i) => {
      const size = sizes[i] ?? 0;
      const childRect =
        node.dir === 'row'
          ? { x: r.x + offset, y: r.y, w: size, h: r.h }
          : { x: r.x, y: r.y + offset, w: r.w, h: size };
      offset += size + gap;
      return place(child, childRect);
    });
    return { ...node, ratios: sizes.map((s) => s / total), children };
  };

  return { rects, tree: place(tree, box), stretch, filled };
}
