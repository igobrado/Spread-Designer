/**
 * Undo and redo as Immer patches (E9, architecture §2): each change stores only the paths it
 * touched, never a copy of the project. Changes are written as pure functions that return the
 * next project; `reconcile` turns that result into fine-grained patches, so undoing one change
 * leaves later unrelated changes (e.g. faces arriving in the background) in place.
 */
import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer';

enablePatches();

interface Entry {
  patches: Patch[];
  inverse: Patch[];
  /** Changes with the same key in a row (one drag, one slider move) form this one step. */
  merge?: string | undefined;
}

export interface ChangeOptions {
  /** False for background changes that are not undo steps. Default true. */
  record?: boolean;
  /** Folds this change into the previous step when that step has the same key. */
  merge?: string | undefined;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Writes the differences between `base` and `next` into `draft` (a draft of `base`). */
function reconcile(draft: Record<string, unknown> | unknown[], base: unknown, next: unknown): void {
  if (Array.isArray(base) && Array.isArray(next) && Array.isArray(draft)) {
    if (draft.length > next.length) draft.length = next.length;
    next.forEach((value, i) => {
      if (i < base.length && value === base[i]) return;
      const old = i < base.length ? base[i] : undefined;
      const child = draft[i];
      if (old !== undefined && sameShape(old, value) && typeof child === 'object' && child !== null) {
        reconcile(child as Record<string, unknown>, old, value);
      } else {
        draft[i] = value;
      }
    });
    return;
  }
  const b = base as Record<string, unknown>;
  const n = next as Record<string, unknown>;
  const d = draft as Record<string, unknown>;
  // Reflect.deleteProperty goes through the Immer proxy, so the removal becomes a patch.
  for (const key of Object.keys(b)) if (!(key in n)) Reflect.deleteProperty(d, key);
  for (const key of Object.keys(n)) {
    const value = n[key];
    if (key in b && value === b[key]) continue;
    const old = b[key];
    const child = d[key];
    if (key in b && sameShape(old, value) && typeof child === 'object' && child !== null) {
      reconcile(child as Record<string, unknown>, old, value);
    } else {
      d[key] = value;
    }
  }
}

function sameShape(a: unknown, b: unknown): boolean {
  return (Array.isArray(a) && Array.isArray(b)) || (isPlainObject(a) && isPlainObject(b));
}

export class History<T extends object> {
  private past: Entry[] = [];
  private future: Entry[] = [];

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /**
   * The state after `recipe`. With `record` (the default) the change becomes an undo step and
   * clears redo; with `merge` it joins the last step if that step has the same key. Returns
   * `base` itself when nothing changed.
   */
  change(base: T, recipe: (state: T) => T, options: ChangeOptions = {}): T {
    const { record = true, merge } = options;
    const next = recipe(base);
    if (next === base) return base;
    const [result, patches, inverse] = produceWithPatches(base, (draft: Draft<T>) => {
      reconcile(draft as Record<string, unknown>, base, next);
    });
    if (record && patches.length > 0) {
      const last = this.past.at(-1);
      if (merge !== undefined && last?.merge === merge && this.future.length === 0) {
        last.patches = [...last.patches, ...patches];
        last.inverse = [...inverse, ...last.inverse];
      } else {
        this.past.push({ patches, inverse, merge });
      }
      this.future = [];
    }
    return result as T;
  }

  /** Previous state, or undefined when there is nothing to undo. */
  undo(current: T): T | undefined {
    const entry = this.past.pop();
    if (!entry) return undefined;
    entry.merge = undefined; // a step that was undone and redone is closed
    this.future.push(entry);
    return applyPatches(current, entry.inverse);
  }

  redo(current: T): T | undefined {
    const entry = this.future.pop();
    if (!entry) return undefined;
    this.past.push(entry);
    return applyPatches(current, entry.patches);
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}
