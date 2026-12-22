import type { JSX, PointerEvent } from 'react';
import { coverSize, effectiveDpi, LOW_DPI, photoPlacement } from '@shared/layout';
import type { Frame, Photo } from '@shared/model';
import { strings } from '@shared/strings';

const t = strings.editor;

export interface FrameState {
  selected?: boolean;
  /** The photo is being panned and zoomed in this frame. */
  cropping?: boolean;
  /** Another frame is dragged over this one: dropping swaps them. */
  dropTarget?: boolean;
  /** This frame is being dragged. */
  dragging?: boolean | undefined;
  locked?: boolean | undefined;
}

/** One frame in mm units: the photo's visible part fills it, cut to the frame (architecture §8). */
export function FrameView(props: {
  frame: Frame;
  photo: Photo | undefined;
  state?: FrameState;
  onPointerDown?(e: PointerEvent, frame: Frame): void;
  onDoubleClick?(frame: Frame): void;
}): JSX.Element {
  const { frame, photo, state = {} } = props;
  const { rect, crop } = frame;
  const style = { left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: frame.z };
  const common = {
    'data-testid': 'frame',
    'data-frame-id': frame.id,
    'data-selected': state.selected || undefined,
    'data-cropping': state.cropping || undefined,
    'data-drop-target': state.dropTarget || undefined,
    'data-dragging': state.dragging || undefined,
    'data-locked': state.locked || undefined,
    onPointerDown: (e: PointerEvent) => props.onPointerDown?.(e, frame),
    onDoubleClick: () => props.onDoubleClick?.(frame),
  };
  if (!photo) {
    return <div className="frame frame-empty" style={style} title={t.emptyFrame} {...common} />;
  }
  const place = photoPlacement(photo, rect, crop);
  const dpi = Math.round(effectiveDpi(photo, coverSize(rect, crop.rotation), crop.zoom));
  const low = dpi < LOW_DPI;
  return (
    <div className="frame" style={style} data-photo-id={photo.id} data-low-dpi={low || undefined} {...common}>
      <img
        className="frame-photo"
        src={`sdimg://preview/${photo.quickHash}`}
        alt=""
        draggable={false}
        decoding="async"
        style={{
          left: place.left,
          top: place.top,
          width: place.width,
          height: place.height,
          transformOrigin: `${place.originX}px ${place.originY}px`,
          transform: crop.rotation ? `rotate(${crop.rotation}deg)` : undefined,
        }}
      />
      {state.locked && (
        <span className="frame-lock" title={strings.frame.locked} data-testid="frame-locked">
          <LockIcon />
        </span>
      )}
      {low && (
        <span className="frame-badge" title={t.lowDpiDetail(dpi, LOW_DPI)} data-testid="low-dpi">
          {dpi} {t.dpi}
        </span>
      )}
    </div>
  );
}

function LockIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
