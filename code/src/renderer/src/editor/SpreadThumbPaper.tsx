import type { JSX } from 'react';
import { stackOrder } from '@shared/freeEdit';
import type { Side } from '@shared/layout';
import type { Photo, Spread } from '@shared/model';

/** A spread drawn small from thumbnails, for the strip and the album overview. */
export function SpreadThumbPaper(props: {
  spread: Spread;
  photos: ReadonlyMap<string, Photo>;
  canvas: { w: number; h: number };
  background: string;
  /** The only printed page, on the first and last spread. */
  side: Side | undefined;
}): JSX.Element {
  const { spread, photos, canvas } = props;
  return (
    <span
      className="spread-thumb-paper"
      style={{
        aspectRatio: `${canvas.w} / ${canvas.h}`,
        background: spread.background ?? props.background,
      }}
    >
      {stackOrder(spread.frames).map((f) => {
        const photo = f.photoId ? photos.get(f.photoId) : undefined;
        return (
          <span
            key={f.id}
            className="spread-thumb-frame"
            style={{
              left: `${(f.rect.x / canvas.w) * 100}%`,
              top: `${(f.rect.y / canvas.h) * 100}%`,
              width: `${(f.rect.w / canvas.w) * 100}%`,
              height: `${(f.rect.h / canvas.h) * 100}%`,
            }}
          >
            {photo && (
              <img
                src={`sdimg://thumb/${photo.quickHash}`}
                alt=""
                loading="lazy"
                draggable={false}
                style={{ objectPosition: `${f.crop.cx * 100}% ${f.crop.cy * 100}%` }}
              />
            )}
          </span>
        );
      })}
      {props.side && <span className={`blank-page blank-page-${props.side === 'left' ? 'right' : 'left'}`} />}
    </span>
  );
}
