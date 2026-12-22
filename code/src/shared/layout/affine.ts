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
  const parts = node.children.map((c) => affineOf(c, aspectOf, gap));
  const gaps = (parts.length - 1) * gap;
  if (node.dir === 'row') {
    return {
      alpha: parts.reduce((s, p) => s + p.alpha, 0),
      beta: parts.reduce((s, p) => s + p.beta, 0) + gaps,
    };
  }
  const alpha = 1 / parts.reduce((s, p) => s + 1 / p.alpha, 0);
  return { alpha, beta: alpha * (parts.reduce((s, p) => s + p.beta / p.alpha, 0) - gaps) };
}

/** Width of a subtree at height h. */
export const widthAt = (a: Affine, h: number): number => a.alpha * h + a.beta;
/** Height of a subtree at width w. */
export const heightAt = (a: Affine, w: number): number => (w - a.beta) / a.alpha;

/** Frame ids of the cells, left to right and top to bottom. */
export function cellIds(node: LayoutNode): string[] {
  return node.kind === 'cell' ? [node.frameId] : node.children.flatMap(cellIds);
}
