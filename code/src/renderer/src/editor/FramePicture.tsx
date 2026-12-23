import type { CSSProperties, JSX } from 'react';
import { drawnLook } from '@shared/frameLook';
import type { Frame, Photo } from '@shared/model';
import { FramePhoto } from './FramePhoto';

/** CSS of a frame's look (E12, T5); `length` turns mm into the lengths of the place it is drawn in. */
export function lookStyles(
  frame: Frame,
  length: (mm: number) => string,
): { clip: CSSProperties; border: CSSProperties | undefined } {
  const look = drawnLook(frame);
  const corner = look.radiusMm > 0 ? { borderRadius: length(look.radiusMm) } : {};
  return {
    clip: corner,
    // A shadow, not a CSS border: browsers round border widths to whole pixels, which here are mm.
    border:
      look.borderMm > 0
        ? { ...corner, boxShadow: `inset 0 0 0 ${length(look.borderMm)} ${look.borderColor}` }
        : undefined,
  };
}

/** A frame's photo with its look, filling a box of `size` (the frame's shape at any scale). */
export function FramePicture(props: {
  frame: Frame;
  photo: Photo;
  size: { w: number; h: number };
  source?: 'preview' | 'thumb';
}): JSX.Element {
  const { frame, photo, size, source } = props;
  const scale = size.w / frame.rect.w;
  const { clip, border } = lookStyles(frame, (mm) => `${mm * scale}px`);
  return (
    <span className="frame-picture" style={clip}>
      <FramePhoto
        photo={photo}
        size={size}
        crop={frame.crop}
        bw={frame.filter === 'bw'}
        {...(source ? { source } : {})}
      />
      {border && <span className="frame-border" style={border} data-testid="frame-border" />}
    </span>
  );
}
