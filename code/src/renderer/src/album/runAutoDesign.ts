import type { AutoDesignOptions, AutoDesignResult } from '@shared/layout';
import type { Photo } from '@shared/model';
import type { AutoDesignRequest } from './autoDesign.worker';

/** Runs auto-design in a fresh Web Worker and resolves with its result. */
export function runAutoDesign(photos: Photo[], options: AutoDesignOptions): Promise<AutoDesignResult> {
  const worker = new Worker(new URL('./autoDesign.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<AutoDesignResult>((resolve, reject) => {
    worker.addEventListener('message', (e: MessageEvent<AutoDesignResult>) => resolve(e.data));
    worker.addEventListener('error', (e) => reject(new Error(e.message || 'Auto-design failed')));
    worker.postMessage({ photos, options } satisfies AutoDesignRequest);
  }).finally(() => worker.terminate());
}
