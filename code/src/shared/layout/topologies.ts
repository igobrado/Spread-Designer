/**
 * Library of layout topologies (architecture §6.3): every ordered slicing tree for 1–8 photos
 * with at most four parts per split. Leaves are numbered in reading order (left to right, top to
 * bottom), so placing photos 0…n−1 in them keeps the chronology. Built once per count and kept.
 */
import type { LayoutNode } from '../model';

export const MAX_PHOTOS_PER_SPREAD = 8;
const MAX_PARTS = 4;

type Dir = 'row' | 'column';

/** Ways to split n into 2…MAX_PARTS ordered positive parts. */
function compositions(n: number): number[][] {
  const out: number[][] = [];
  const walk = (left: number, acc: number[]): void => {
    if (left === 0) {
      if (acc.length >= 2) out.push(acc);
      return;
    }
    if (acc.length === MAX_PARTS) return;
    for (let p = 1; p <= left; p++) if (p < n) walk(left - p, [...acc, p]);
  };
  walk(n, []);
  return out;
}

/** Trees for `count` leaves starting at leaf `first`, whose root splits in `dir` (or a single leaf). */
function build(first: number, count: number, dir: Dir): LayoutNode[] {
  if (count === 1) return [{ kind: 'cell', frameId: String(first) }];
  const other: Dir = dir === 'row' ? 'column' : 'row';
  const out: LayoutNode[] = [];
  for (const parts of compositions(count)) {
    // Children of a split alternate direction; nesting the same direction adds nothing new.
    let combos: LayoutNode[][] = [[]];
    let start = first;
    for (const size of parts) {
      const options = build(start, size, other);
      combos = combos.flatMap((c) => options.map((o) => [...c, o]));
      start += size;
    }
    for (const children of combos) {
      out.push({ kind: 'split', dir, ratios: children.map(() => 1 / children.length), children });
    }
  }
  return out;
}

const library = new Map<number, readonly LayoutNode[]>();

/** All topologies for `count` photos, in a fixed order. Leaf frame ids are "0", "1", … */
export function topologies(count: number): readonly LayoutNode[] {
  if (count < 1 || count > MAX_PHOTOS_PER_SPREAD)
    throw new RangeError(`Layouts exist for 1–8 photos, not ${count}`);
  let trees = library.get(count);
  if (!trees) {
    trees = count === 1 ? build(0, 1, 'row') : [...build(0, count, 'row'), ...build(0, count, 'column')];
    library.set(count, trees);
  }
  return trees;
}
