import type { LayoutChoices, LayoutPhoto, SpreadArea, SpreadCandidate } from '@shared/layout';
import type { ToEdge } from '@shared/model';
import type { LayoutRequest } from './layout.worker';

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (result: unknown) => void>();

/** One long-lived worker: a spread layout is wanted on every drop, so it is not started each time. */
function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (e: MessageEvent<{ id: number; result: unknown }>) => {
      pending.get(e.data.id)?.(e.data.result);
      pending.delete(e.data.id);
    });
  }
  return worker;
}

function ask<T>(request: (id: number) => LayoutRequest): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve) => {
    pending.set(id, resolve as (result: unknown) => void);
    getWorker().postMessage(request(id));
  });
}

/** The layouts offered for a spread's photos. */
export const findChoices = (photos: LayoutPhoto[], area: SpreadArea): Promise<LayoutChoices> =>
  ask((id) => ({ id, want: 'choices', photos, area }));

/** The best layout with as much of it at the page edge as `toEdge` says. */
export const findBest = (
  photos: LayoutPhoto[],
  area: SpreadArea,
  toEdge: ToEdge | undefined,
): Promise<SpreadCandidate | undefined> => ask((id) => ({ id, want: 'best', photos, area, toEdge }));
