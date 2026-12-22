import { useRef, type JSX } from 'react';
import { cropForCell, MAX_CROP_ZOOM } from '@shared/layout';
import type { FrameCrop, Project } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { setFrameCrop } from '@shared/spreadEdit';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import { removeSelectedFrame } from './commands';
import { useEditorStore } from './editorStore';
import { newGestureKey } from './gestures';

const t = strings.frame;
const MAX_ROTATION = 45;

/** Properties of the selected frame: zoom and rotation of its photo, reset and remove (E4). */
export function FrameProperties(props: {
  project: Project;
  canvas: { w: number; h: number };
}): JSX.Element | null {
  const { project, canvas } = props;
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const frameId = useEditorStore((s) => s.selectedFrameId);
  const cropping = useEditorStore((s) => s.cropFrameId === frameId);
  // One slider drag or key press sequence on a slider is one undo step.
  const merge = useRef('');
  const spread = project.spreads[spreadIndex];
  const frame = spread?.frames.find((f) => f.id === frameId);
  const photo = frame?.photoId ? project.photos.find((p) => p.id === frame.photoId) : undefined;
  if (!spread || !frame || !photo) return null;

  const setCrop = (crop: FrameCrop, key?: string): void =>
    useProjectStore
      .getState()
      .update((p) => setFrameCrop(p, spread.id, frame.id, crop), key ? { merge: key } : {});
  const startGesture = (): void => {
    merge.current = newGestureKey('slider');
  };

  return (
    <div className="frame-properties" data-testid="frame-properties">
      <div className="field">
        <span className="field-label">{t.photo}</span>
        <span className="field-value" title={photo.path}>
          {fileName(photo.path)}
        </span>
      </div>
      <label className="field">
        <span className="field-label">{t.zoom}</span>
        <input
          type="range"
          min={1}
          max={MAX_CROP_ZOOM / 2}
          step={0.01}
          value={frame.crop.zoom}
          onPointerDown={startGesture}
          onKeyDown={startGesture}
          onChange={(e) => setCrop({ ...frame.crop, zoom: Number(e.target.value) }, merge.current)}
          data-testid="crop-zoom"
        />
        <span className="field-value">{Math.round(frame.crop.zoom * 100)} %</span>
      </label>
      <label className="field">
        <span className="field-label">{t.rotation}</span>
        <input
          type="range"
          min={-MAX_ROTATION}
          max={MAX_ROTATION}
          step={0.5}
          value={frame.crop.rotation}
          onPointerDown={startGesture}
          onKeyDown={startGesture}
          onChange={(e) => setCrop({ ...frame.crop, rotation: Number(e.target.value) }, merge.current)}
          data-testid="crop-rotation"
        />
        <span className="field-value">
          {frame.crop.rotation}
          {t.degrees}
        </span>
      </label>
      <p className="hint">{cropping ? t.cropping : t.cropHint}</p>
      <div className="frame-actions">
        <button className="button" onClick={() => setCrop(cropForCell(photo, frame.rect.w / frame.rect.h))}>
          {t.resetCrop}
        </button>
        <button className="button" onClick={() => removeSelectedFrame(canvas)} data-testid="frame-remove">
          {t.remove}
        </button>
      </div>
    </div>
  );
}
