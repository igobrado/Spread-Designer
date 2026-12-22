import { useRef, type JSX } from 'react';
import { cropForCell, MAX_CROP_ZOOM } from '@shared/layout';
import type { FrameCrop, Project } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { setFrameCrop } from '@shared/spreadEdit';
import { canSaveTemplate, photoCount, templatesFor } from '@shared/albumEdit';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import {
  applyTemplateToCurrent,
  removeTemplate,
  saveCurrentTemplate,
  moveSelectedLayer,
  removeSelectedFrame,
  toggleSelectedLock,
  toggleSpreadMode,
} from './commands';
import { useEditorStore } from './editorStore';
import { newGestureKey } from './gestures';

const t = strings.frame;
const MAX_ROTATION = 45;

type Props = { project: Project; canvas: { w: number; h: number } };

/** Layout mode of the open spread (E5), then the selected frame's properties. */
export function SpreadProperties(props: Props): JSX.Element | null {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spread = props.project.spreads[spreadIndex];
  if (!spread) return null;
  const te = strings.editor;
  const set = (mode: 'grid' | 'free'): void => {
    if (spread.mode !== mode) void toggleSpreadMode(props.canvas);
  };
  return (
    <>
      <div className="properties-section">
        <div className="field">
          <span className="field-label">{te.layout}</span>
          <span className="segmented" role="group" aria-label={te.layout}>
            <button aria-pressed={spread.mode === 'grid'} onClick={() => set('grid')} data-testid="mode-grid">
              {te.grid}
            </button>
            <button aria-pressed={spread.mode === 'free'} onClick={() => set('free')} data-testid="mode-free">
              {te.free}
            </button>
          </span>
        </div>
      </div>
      <FrameProperties {...props} />
      <TemplatesSection {...props} />
    </>
  );
}

/** The selected frame: zoom and rotation of its photo, reset and remove (E4), layers and lock (E5). */
function FrameProperties(props: Props): JSX.Element | null {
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
    <div className="frame-properties properties-section" data-testid="frame-properties">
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
      <p className="hint">
        {frame.locked ? t.locked : cropping ? t.cropping : spread.mode === 'free' ? t.freeHint : t.cropHint}
      </p>
      <div className="frame-actions">
        <button className="button" onClick={() => setCrop(cropForCell(photo, frame.rect.w / frame.rect.h))}>
          {t.resetCrop}
        </button>
        <button
          className="button"
          onClick={() => removeSelectedFrame(canvas)}
          disabled={frame.locked}
          data-testid="frame-remove"
        >
          {t.remove}
        </button>
      </div>
      {spread.mode === 'free' && (
        <div className="frame-actions">
          <button className="button" onClick={() => moveSelectedLayer(1)} data-testid="frame-forward">
            {t.bringForward}
          </button>
          <button className="button" onClick={() => moveSelectedLayer(-1)} data-testid="frame-backward">
            {t.sendBackward}
          </button>
          <label className="field-inline">
            <input
              type="checkbox"
              checked={Boolean(frame.locked)}
              onChange={toggleSelectedLock}
              data-testid="frame-lock"
            />
            {t.lock}
          </label>
        </div>
      )}
    </div>
  );
}

/** Saved layouts (E10): save the open spread's layout, apply one with the same photo count. */
function TemplatesSection(props: Props): JSX.Element | null {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spread = props.project.spreads[spreadIndex];
  if (!spread) return null;
  const tt = strings.templates;
  const count = photoCount(spread);
  const templates = templatesFor(props.project, spread);
  return (
    <div className="properties-section" data-testid="templates">
      <span className="field-label">{tt.title}</span>
      {count > 0 &&
        (templates.length ? (
          <ul className="template-list">
            {templates.map((tpl) => (
              <li key={tpl.id} className="template-item" data-testid="template-item">
                <span title={tpl.name}>{tpl.name}</span>
                <button
                  className="button"
                  onClick={() => applyTemplateToCurrent(tpl.id, props.canvas)}
                  data-testid="template-apply"
                >
                  {tt.apply}
                </button>
                <button
                  className="button"
                  onClick={() => removeTemplate(tpl.id)}
                  data-testid="template-delete"
                >
                  {tt.delete}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">{tt.none(count)}</p>
        ))}
      <div className="frame-actions">
        <button
          className="button"
          onClick={saveCurrentTemplate}
          disabled={!canSaveTemplate(props.project, spread.id)}
          title={canSaveTemplate(props.project, spread.id) ? undefined : tt.cannotSave}
          data-testid="template-save"
        >
          {tt.save}
        </button>
      </div>
    </div>
  );
}
