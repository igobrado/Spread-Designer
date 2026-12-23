import type { JSX } from 'react';
import { photoPlacement } from '@shared/layout';
import type { FrameCrop, Photo } from '@shared/model';

/** A photo placed in a frame of `size` with its crop; the frame around it does the cutting. */
export function FramePhoto(props: {
  photo: Photo;
  size: { w: number; h: number };
  crop: FrameCrop;
  bw?: boolean;
  source?: 'preview' | 'thumb';
}): JSX.Element {
  const { photo, size, crop, bw, source = 'preview' } = props;
  const place = photoPlacement(photo, size, crop);
  return (
    <img
      className="frame-photo"
      src={`sdimg://${source}/${photo.quickHash}`}
      alt=""
      draggable={false}
      decoding="async"
      loading={source === 'thumb' ? 'lazy' : undefined}
      style={{
        filter: bw ? 'grayscale(1)' : undefined,
        left: place.left,
        top: place.top,
        width: place.width,
        height: place.height,
        transformOrigin: `${place.originX}px ${place.originY}px`,
        transform: crop.rotation ? `rotate(${crop.rotation}deg)` : undefined,
      }}
    />
  );
}
