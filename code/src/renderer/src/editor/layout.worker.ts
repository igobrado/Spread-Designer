/** Web Worker: spread layouts are computed here so the window stays responsive (architecture §3). */
import { layoutSpread, type LayoutPhoto, type SpreadOptions } from '@shared/layout';
import type { RectMm } from '@shared/model';

export interface LayoutRequest {
  id: number;
  photos: LayoutPhoto[];
  zone: RectMm;
  options: SpreadOptions;
}

self.addEventListener('message', (event: MessageEvent<LayoutRequest>) => {
  const { id, photos, zone, options } = event.data;
  self.postMessage({ id, candidates: layoutSpread(photos, zone, options) });
});
