/** Web Worker: auto-design runs here so the window stays responsive (architecture §3). */
import { autoDesign, type AutoDesignOptions } from '@shared/layout';
import type { Photo } from '@shared/model';

export interface AutoDesignRequest {
  photos: Photo[];
  options: AutoDesignOptions;
}

self.addEventListener('message', (event: MessageEvent<AutoDesignRequest>) => {
  const { photos, options } = event.data;
  self.postMessage(autoDesign(photos, options));
});
