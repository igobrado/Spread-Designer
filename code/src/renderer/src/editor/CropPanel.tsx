import { useEffect, useRef, useState, type JSX } from 'react';
import { frameDpi } from '@shared/albumCheck';
import { cropForCell, LOW_DPI, MAX_CROP_ZOOM, photoPlacement } from '@shared/layout';
import type { Frame, FrameCrop, Photo } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { setFrameCrop } from '@shared/spreadEdit';
import { strings } from '@shared/strings';
import { tokenPx } from '../lib/tokens';
import { useProjectStore } from '../project/store';
import { Icon } from '../shell/Icon';
import { FramePhoto } from './FramePhoto';
import { FramePicture } from './FramePicture';
import { newGestureKey } from './gestures';

const t = strings.frame;
const MAX_ROTATION = 45;
/** Share of the panel the frame fills; the rest shows the part of the photo that is cut off. */
const FRAME_SHARE = 0.8;
/** Wheel events closer together than this are one undo step. */
const WHEEL_BURST_MS = 400;
/** Screen pixels one arrow key press moves the photo. */
const KEY_STEP = 6;
const ARROWS: Record<string, [number, number] | undefined> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

/**
 * The selected photo large at the top of the inspector (E4): drag moves it in its frame, scroll or
 * the sliders zoom and turn it. What the frame cuts off is shown faded around it.
 */
export function CropPanel(props: { spreadId: string; frame: Frame; photo: Photo }): JSX.Element {
  const { spreadId, frame, photo } = props;
  const { crop, rect } = frame;
  const [stage] = useState(() => ({
    w: tokenPx('--size-panel-right', 340) - 2 * tokenPx('--space-4', 16) - tokenPx('--border-width', 1),
    h: tokenPx('--size-crop-stage', 236),
  }));
  const [panning, setPanning] = useState(false);
  const stageRef = useRef<HTMLButtonElement>(null);
  /** One slider drag or key press sequence on a slider is one undo step. */
  const merge = useRef('');
  const startGesture = (): void => {
    merge.current = newGestureKey('slider');
  };

  const k = Math.min((stage.w * FRAME_SHARE) / rect.w, (stage.h * FRAME_SHARE) / rect.h);
  const size = { w: rect.w * k, h: rect.h * k };
  const box = { left: (stage.w - size.w) / 2, top: (stage.h - size.h) / 2, width: size.w, height: size.h };
  const place = photoPlacement(photo, size, crop);
  const cropped = place.width > size.w + 0.5 || place.height > size.h + 0.5;
  const dpi = frameDpi(frame, photo);

  const setCrop = (next: FrameCrop, key?: string): void =>
    useProjectStore
      .getState()
      .update((p) => setFrameCrop(p, spreadId, frame.id, next), key ? { merge: key } : {});

  /** `from` moved by screen pixels, turned into the photo's own axes. */
  const moved = (from: FrameCrop, dx: number, dy: number): FrameCrop => {
    const a = (-from.rotation * Math.PI) / 180;
    return {
      ...from,
      cx: from.cx - (dx * Math.cos(a) - dy * Math.sin(a)) / place.width,
      cy: from.cy - (dx * Math.sin(a) + dy * Math.cos(a)) / place.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent): void => {
    if (e.button !== 0 || !cropped) return;
    const { clientX, clientY } = e;
    const key = newGestureKey('crop');
    setPanning(true);
    const move = (ev: PointerEvent): void =>
      setCrop(moved(crop, ev.clientX - clientX, ev.clientY - clientY), key);
    const end = (): void => {
      setPanning(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  // Not passive, so zooming the photo does not scroll the panel.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let key = '';
    let at = 0;
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      if (e.timeStamp - at > WHEEL_BURST_MS) key = newGestureKey('wheel');
      at = e.timeStamp;
      const factor = Math.exp(-(e.deltaY || e.deltaX) * 0.002);
      useProjectStore.getState().update(
        (p) => {
          const now = p.spreads.find((s) => s.id === spreadId)?.frames.find((f) => f.id === frame.id);
          return now ? setFrameCrop(p, spreadId, frame.id, { ...now.crop, zoom: now.crop.zoom * factor }) : p;
        },
        { merge: key },
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [spreadId, frame.id]);

  return (
    <>
      <h2 className="crop-title" title={photo.path}>
        {fileName(photo.path)}
      </h2>
      <button
        ref={stageRef}
        className="crop-stage"
        aria-label={t.cropStage}
        data-testid="crop-stage"
        data-cropped={cropped || undefined}
        data-panning={panning || undefined}
        onPointerDown={onPointerDown}
        onKeyDown={(e) => {
          const step = ARROWS[e.key];
          if (!step) return;
          e.preventDefault();
          if (!e.repeat) startGesture();
          setCrop(moved(crop, ...step), merge.current);
        }}
      >
        <span className="crop-box crop-outside" style={box}>
          <FramePhoto photo={photo} size={size} crop={crop} bw={frame.filter === 'bw'} />
        </span>
        <span className="crop-box crop-inside" style={box}>
          <FramePicture frame={frame} photo={photo} size={size} />
        </span>
        <span className="crop-box crop-edge" style={box} />
      </button>
      <div className="crop-sliders">
        <label className="field-label" htmlFor="crop-zoom">
          {t.zoom}
        </label>
        <input
          id="crop-zoom"
          type="range"
          min={1}
          max={MAX_CROP_ZOOM / 2}
          step={0.01}
          value={crop.zoom}
          onPointerDown={startGesture}
          onKeyDown={startGesture}
          onChange={(e) => setCrop({ ...crop, zoom: Number(e.target.value) }, merge.current)}
          data-testid="crop-zoom"
        />
        <span className="crop-value">{Math.round(crop.zoom * 100)}%</span>
        <button
          className="icon-button icon-button-sm"
          aria-label={t.resetZoom}
          title={t.resetZoom}
          disabled={crop.zoom === 1}
          onClick={() => setCrop({ ...crop, zoom: 1 })}
        >
          <Icon name="close" />
        </button>
        <label className="field-label" htmlFor="crop-rotation">
          {t.rotation}
        </label>
        <input
          id="crop-rotation"
          type="range"
          min={-MAX_ROTATION}
          max={MAX_ROTATION}
          step={0.5}
          value={crop.rotation}
          onPointerDown={startGesture}
          onKeyDown={startGesture}
          onChange={(e) => setCrop({ ...crop, rotation: Number(e.target.value) }, merge.current)}
          data-testid="crop-rotation"
        />
        <span className="crop-value">
          {crop.rotation}
          {t.degrees}
        </span>
        <button
          className="icon-button icon-button-sm"
          aria-label={t.resetRotation}
          title={t.resetRotation}
          disabled={crop.rotation === 0}
          onClick={() => setCrop({ ...crop, rotation: 0 })}
        >
          <Icon name="close" />
        </button>
      </div>
      {dpi < LOW_DPI && <p className="dpi-low">{strings.editor.lowDpiDetail(dpi, LOW_DPI)}</p>}
      <p className="hint">{frame.locked ? t.locked : cropped ? t.cropHint : t.wholeHint}</p>
      <button
        className="button"
        disabled={crop.zoom === 1 && crop.rotation === 0}
        onClick={() => setCrop(cropForCell(photo, rect.w / rect.h))}
        data-testid="crop-reset"
      >
        <Icon name="reset" />
        {t.resetCrop}
      </button>
    </>
  );
}
