/**
 * Fitting a slicing tree into a zone (architecture §6.2): every cell has exactly its photo's
 * shape, so nothing is cropped; the tree is as large as the zone allows and centred in it.
 */
import type { LayoutNode, RectMm } from '../model';
import { affineOf, heightAt, widthAt, type AspectOf } from './affine';

export interface FitResult {
  /** Cell rectangles in mm, by frame id. */
  rects: Record<string, RectMm>;
  /** The same tree with `ratios` set from the computed sizes. */
  tree: LayoutNode;
  /** True when the tree fills the zone completely; otherwise it is centred with empty space. */
  filled: boolean;
}

/** Zone for photos: the canvas minus the margin on every side. */
export function zoneOf(canvas: { w: number; h: number }, margin: number): RectMm {
  return { x: margin, y: margin, w: canvas.w - 2 * margin, h: canvas.h - 2 * margin };
}

export function fitTree(tree: LayoutNode, aspectOf: AspectOf, zone: RectMm, gap: number): FitResult {
  const root = affineOf(tree, aspectOf, gap);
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
    const parts = node.children.map((c) => affineOf(c, aspectOf, gap));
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

  return { rects, tree: place(tree, box), filled };
}
