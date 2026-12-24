/** Web Worker: spread layouts are computed here so the window stays responsive (architecture §3). */
import { bestLayout, layoutChoices, type LayoutPhoto, type SpreadArea } from '@shared/layout';
import type { ToEdge } from '@shared/model';

export type LayoutRequest = { id: number; photos: LayoutPhoto[]; area: SpreadArea } & (
  { want: 'choices' } | { want: 'best'; toEdge: ToEdge | undefined }
);

self.addEventListener('message', (event: MessageEvent<LayoutRequest>) => {
  const { id, photos, area } = event.data;
  const result =
    event.data.want === 'choices' ? layoutChoices(photos, area) : bestLayout(photos, area, event.data.toEdge);
  self.postMessage({ id, result });
});
