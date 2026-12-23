import { memo, type JSX } from 'react';
import { stackOrder } from '@shared/freeEdit';
import type { Side } from '@shared/layout';
import type { Photo, Spread } from '@shared/model';
import { strings } from '@shared/strings';
import { textBoxStyle } from '@shared/text';
import { FramePicture } from './FramePicture';

/** A spread beside the open one, in the stage's mm: a click opens it, a photo can be dropped on it. */
export const SpreadPeek = memo(function SpreadPeek(props: {
  spread: Spread;
  index: number;
  /** Left edge on the stage, mm. */
  x: number;
  photos: ReadonlyMap<string, Photo>;
  canvas: { w: number; h: number };
  background: string;
  side: Side | undefined;
  dropTarget: boolean;
}): JSX.Element {
  const { spread, photos, canvas, side } = props;
  return (
    <button
      className="spread-peek"
      data-testid="spread-peek"
      data-peek-id={spread.id}
      data-peek-index={props.index}
      data-drop-target={props.dropTarget || undefined}
      aria-label={strings.toolbar.spread(props.index + 1)}
      style={{
        left: props.x,
        width: canvas.w,
        height: canvas.h,
        background: spread.background ?? props.background,
      }}
    >
      {stackOrder(spread.frames).map((f) => {
        const photo = f.photoId ? photos.get(f.photoId) : undefined;
        return (
          <span
            key={f.id}
            className="frame"
            style={{ left: f.rect.x, top: f.rect.y, width: f.rect.w, height: f.rect.h }}
          >
            {photo && <FramePicture frame={f} photo={photo} size={f.rect} />}
          </span>
        );
      })}
      {spread.texts.map((t) => (
        <span key={t.id} className="text-box" style={{ ...textBoxStyle(t), zIndex: t.z }}>
          {t.text}
        </span>
      ))}
      {side && <span className={`blank-page blank-page-${side === 'left' ? 'right' : 'left'}`} />}
    </button>
  );
});
