import type { JSX } from 'react';
import { effectiveDpi, LOW_DPI, visibleArea } from '@shared/layout';
import type { Frame, Photo } from '@shared/model';
import { strings } from '@shared/strings';

const t = strings.editor;

/** One frame in mm units: the photo's visible part fills it, cut to the frame (architecture §8). */
export function FrameView({ frame, photo }: { frame: Frame; photo: Photo | undefined }): JSX.Element {
  const { rect, crop } = frame;
  const style = { left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: frame.z };
  if (!photo) {
    return <div className="frame frame-empty" style={style} title={t.emptyFrame} data-testid="frame" />;
  }
  const area = visibleArea(photo, rect.w / rect.h, crop);
  const imgW = rect.w / area.w;
  const imgH = rect.h / area.h;
  const dpi = Math.round(effectiveDpi(photo, rect, crop.zoom));
  const low = dpi < LOW_DPI;
  return (
    <div
      className="frame"
      style={style}
      data-testid="frame"
      data-photo-id={photo.id}
      data-low-dpi={low || undefined}
    >
      <img
        className="frame-photo"
        src={`sdimg://preview/${photo.quickHash}`}
        alt=""
        draggable={false}
        decoding="async"
        style={{ left: -area.x * imgW, top: -area.y * imgH, width: imgW, height: imgH }}
      />
      {low && (
        <span className="frame-badge" title={t.lowDpiDetail(dpi, LOW_DPI)} data-testid="low-dpi">
          {dpi} {t.dpi}
        </span>
      )}
    </div>
  );
}
