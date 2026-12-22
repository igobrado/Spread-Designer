/**
 * Affine description of a slicing tree (architecture §6.1): a subtree of height h is
 * `α·h + β` wide, exactly, gaps included.
 *   leaf:   α = aspect, β = 0
 *   row:    α = Σαᵢ, β = Σβᵢ + (n−1)·gap
 *   column: α = 1 / Σ(1/αᵢ), β = α·(Σ(βᵢ/αᵢ) − (n−1)·gap)
 */
import type { LayoutNode } from '../model';

export interface Affine {
  alpha: number;
  beta: number;
}

/** Width/height of the photo shown in a cell, by frame id. */
export type AspectOf = (frameId: string) => number;

export function affineOf(node: LayoutNode, aspectOf: AspectOf, gap: number): Affine {
  if (node.kind === 'cell') return { alpha: aspectOf(node.frameId), beta: 0 };
  // Hot path of the layout search: plain loops, no intermediate arrays.
  const n = node.children.length;
  const gaps = (n - 1) * gap;
  if (node.dir === 'row') {
    let alpha = 0;
    let beta = gaps;
    for (const child of node.children) {
      const p = affineOf(child, aspectOf, gap);
      alpha += p.alpha;
      beta += p.beta;
    }
    return { alpha, beta };
  }
  let inv = 0;
  let ratio = 0;
  for (const child of node.children) {
    const p = affineOf(child, aspectOf, gap);
    inv += 1 / p.alpha;
    ratio += p.beta / p.alpha;
  }
  const alpha = 1 / inv;
  return { alpha, beta: alpha * (ratio - gaps) };
}

/** Width of a subtree at height h. */
export const widthAt = (a: Affine, h: number): number => a.alpha * h + a.beta;
/** Height of a subtree at width w. */
export const heightAt = (a: Affine, w: number): number => (w - a.beta) / a.alpha;

/** Frame ids of the cells, left to right and top to bottom. */
export function cellIds(node: LayoutNode): string[] {
  return node.kind === 'cell' ? [node.frameId] : node.children.flatMap(cellIds);
}
