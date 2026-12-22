import type { LayoutPhoto, SpreadCandidate, SpreadOptions } from '@shared/layout';
import type { RectMm } from '@shared/model';
import type { LayoutRequest } from './layout.worker';

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (candidates: SpreadCandidate[]) => void>();

/** One long-lived worker: a spread layout is wanted on every drop, so it is not started each time. */
function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (e: MessageEvent<{ id: number; candidates: SpreadCandidate[] }>) => {
      pending.get(e.data.id)?.(e.data.candidates);
      pending.delete(e.data.id);
    });
  }
  return worker;
}

/** Layouts for one spread, best first (architecture §6.3–6.4). */
export function layoutCandidates(
  photos: LayoutPhoto[],
  zone: RectMm,
  options: SpreadOptions,
): Promise<SpreadCandidate[]> {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    getWorker().postMessage({ id, photos, zone, options } satisfies LayoutRequest);
  });
}
