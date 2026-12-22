import { useEffect, useRef, useState, type JSX } from 'react';
import { frameDpi } from '@shared/albumCheck';
import { cropForCell, LOW_DPI, MAX_CROP_ZOOM, type SpreadCandidate } from '@shared/layout';
import type { FrameCrop, Project } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { setFrameCrop, spreadSide } from '@shared/spreadEdit';
import { canSaveTemplate, photoCount, templatesFor } from '@shared/albumEdit';
import type { TextBox } from '@shared/model';
import {
  missingFonts,
  removeTextBox,
  setProjectBackground,
  setSpreadBackground,
  updateTextBox,
} from '@shared/text';
import { useFonts } from './fonts';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import {
  addSpreadAfterCurrent,
  applyTemplateToCurrent,
  applyVariant,
  currentVariant,
  deleteCurrentSpread,
  loadVariants,
  removeTemplate,
  saveCurrentTemplate,
  moveSelectedLayer,
  removeSelectedFrame,
  toggleSelectedLock,
} from './commands';
import { useEditorStore } from './editorStore';
import { newGestureKey } from './gestures';

const t = strings.frame;
const MAX_ROTATION = 45;
/** Layouts shown in the inspector; Album › Next Layout Variant reaches the rest. */
const MAX_VARIANTS = 6;

type Props = { project: Project; canvas: { w: number; h: number } };

/** Right-hand inspector: the selection first, then the open spread's layouts, background and size. */
export function SpreadProperties(props: Props): JSX.Element | null {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spread = props.project.spreads[spreadIndex];
  if (!spread) return <p className="empty panel-empty">{strings.editor.noSpreads}</p>;
  return (
    <div className="panel-sections">
      <FrameProperties {...props} />
      <TextProperties {...props} />
      <LayoutsSection {...props} />
      <BackgroundSection {...props} />
      <TemplatesSection {...props} />
      <SpreadSection {...props} />
    </div>
  );
}

/** Other layouts for the open grid spread's photos, drawn small; a click applies one (A4). */
function LayoutsSection(props: Props): JSX.Element | null {
  const { project, canvas } = props;
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spread = project.spreads[spreadIndex];
  const [state, setState] = useState<{ key: string; candidates: SpreadCandidate[] }>();
  const ti = strings.inspector;
  const photoIds = spread?.frames.flatMap((f) => (f.photoId ? [f.photoId] : [])).sort() ?? [];
  const key = spread
    ? `${spread.id}:${spread.mode}:${photoIds.join('|')}@${JSON.stringify(project.settings)}@${spreadSide(project, spread.id)}`
    : '';

  useEffect(() => {
    if (!spread || spread.mode !== 'grid' || !spread.tree) return;
    let live = true;
    void loadVariants(canvas).then((candidates) => {
      if (live && candidates) setState({ key, candidates: candidates.slice(0, MAX_VARIANTS) });
    });
    return () => {
      live = false;
    };
    // `key` covers everything the candidates depend on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!spread || photoIds.length === 0) return null;
  const ready = state?.key === key ? state.candidates : undefined;
  const current = ready ? currentVariant(spread.id, ready) : -1;
  return (
    <section className="panel-section" data-testid="layouts">
      <div className="section-head">
        <h2 className="section-title">{ti.layouts}</h2>
        <span className="section-meta">{ti.photosOnSpread(photoIds.length)}</span>
      </div>
      {spread.mode !== 'grid' ? (
        <p className="hint">{ti.layoutsFree}</p>
      ) : !ready ? (
        <p className="hint">{ti.layoutsLoading}</p>
      ) : ready.length < 2 ? (
        <p className="hint">{strings.editor.noVariants}</p>
      ) : (
        <div className="variant-grid">
          {ready.map((c, n) => (
            <button
              key={n}
              className="variant"
              aria-pressed={n === current}
              aria-label={ti.layoutN(n + 1)}
              title={ti.layoutN(n + 1)}
              onClick={() => applyVariant(c)}
              data-testid="layout-variant"
              style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}
            >
              {Object.entries(c.rects).map(([id, r]) => (
                <span
                  key={id}
                  className="variant-cell"
                  style={{
                    left: `${(r.x / canvas.w) * 100}%`,
                    top: `${(r.y / canvas.h) * 100}%`,
                    width: `${(r.w / canvas.w) * 100}%`,
                    height: `${(r.h / canvas.h) * 100}%`,
                  }}
                />
              ))}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Size and margin of the open spread; add or delete spreads (E8). */
function SpreadSection(props: Props): JSX.Element {
  const ti = strings.inspector;
  const round = (v: number): number => Math.round(v * 10) / 10;
  return (
    <section className="panel-section">
      <h2 className="section-title">{ti.spread}</h2>
      <dl className="info-list">
        <dt>{ti.size}</dt>
        <dd>{ti.sizeMm(round(props.canvas.w), round(props.canvas.h))}</dd>
        <dt>{ti.margin}</dt>
        <dd>{ti.mm(round(props.project.settings.marginMm))}</dd>
      </dl>
      <div className="frame-actions">
        <button className="button" onClick={() => addSpreadAfterCurrent(props.canvas)}>
          {strings.actions['album.addSpread']}
        </button>
        <button className="button" onClick={() => deleteCurrentSpread(props.canvas)}>
          {strings.actions['album.deleteSpread']}
        </button>
      </div>
    </section>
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
  const dpi = frameDpi(frame, photo);

  const setCrop = (crop: FrameCrop, key?: string): void =>
    useProjectStore
      .getState()
      .update((p) => setFrameCrop(p, spread.id, frame.id, crop), key ? { merge: key } : {});
  const startGesture = (): void => {
    merge.current = newGestureKey('slider');
  };

  return (
    <section className="panel-section" data-testid="frame-properties">
      <h2 className="section-title">{t.photo}</h2>
      <div className="photo-summary-row">
        <img
          className="photo-summary-thumb"
          src={`sdimg://thumb/${photo.quickHash}`}
          alt=""
          draggable={false}
        />
        <div className="photo-summary-text">
          <span className="field-value" title={photo.path}>
            {fileName(photo.path)}
          </span>
          <span className="hint">{strings.library.sizePx(photo.widthPx, photo.heightPx)}</span>
          <span className={dpi < LOW_DPI ? 'dpi dpi-low' : 'dpi'}>
            {dpi < LOW_DPI ? strings.editor.lowDpiDetail(dpi, LOW_DPI) : t.prints(dpi)}
          </span>
        </div>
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
    </section>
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
    <section className="panel-section" data-testid="templates">
      <h2 className="section-title">{tt.title}</h2>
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
    </section>
  );
}

/** A colour field with an eyedropper button that picks the colour from a photo (T2). */
function ColourField(props: {
  label: string;
  value: string;
  target: 'spread' | 'project' | 'text';
  testId: string;
  /** `merge` groups the changes of one colour picker session into one undo step. */
  onChange(colour: string, merge: string): void;
}): JSX.Element {
  const picking = useEditorStore((s) => s.eyedropper === props.target);
  const merge = useRef('');
  return (
    <div className="field">
      <span className="field-label">{props.label}</span>
      <input
        type="color"
        value={props.value}
        onFocus={() => (merge.current = newGestureKey('colour'))}
        onChange={(e) => props.onChange(e.target.value, merge.current)}
        data-testid={props.testId}
      />
      <button
        className="button icon-button"
        aria-pressed={picking}
        title={strings.background.pick}
        aria-label={strings.background.pick}
        onClick={() => useEditorStore.getState().setEyedropper(picking ? undefined : props.target)}
        data-testid={`${props.testId}-pick`}
      >
        <PipetteIcon />
      </button>
    </div>
  );
}

function PipetteIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M11.5 1.5a2 2 0 0 1 2.9 2.9L12.6 6.2l.7.7-1.4 1.4-.7-.7-5.6 5.6H3.5v-2.1L9.1 5.5l-.7-.7 1.4-1.4.7.7z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Background colour of the open spread and of the whole album (T2). */
function BackgroundSection(props: Props): JSX.Element | null {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const picking = useEditorStore((s) => s.eyedropper === 'spread' || s.eyedropper === 'project');
  const spread = props.project.spreads[spreadIndex];
  if (!spread) return null;
  const tb = strings.background;
  const album = props.project.settings.background;
  const update = useProjectStore.getState().update;
  return (
    <section className="panel-section" data-testid="background">
      <h2 className="section-title">{tb.title}</h2>
      <ColourField
        label={tb.spread}
        value={spread.background ?? album}
        target="spread"
        testId="background-spread"
        onChange={(c, merge) => update((p) => setSpreadBackground(p, spread.id, c), { merge })}
      />
      <label className="field-inline">
        <input
          type="checkbox"
          checked={spread.background === undefined}
          onChange={(e) =>
            update((p) => setSpreadBackground(p, spread.id, e.target.checked ? undefined : album))
          }
          data-testid="background-same"
        />
        {tb.sameAsAlbum}
      </label>
      <ColourField
        label={tb.album}
        value={album}
        target="project"
        testId="background-album"
        onChange={(c, merge) => update((p) => setProjectBackground(p, c), { merge })}
      />
      {picking && <p className="hint">{tb.picking}</p>}
    </section>
  );
}

/** Font, size, line height, alignment and colour of the selected text box (T1). */
function TextProperties(props: Props): JSX.Element | null {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const textId = useEditorStore((s) => s.selectedTextId);
  const families = useFonts((s) => s.families);
  const installed = useFonts((s) => s.installed);
  const loaded = useFonts((s) => s.loaded);
  const spread = props.project.spreads[spreadIndex];
  const box = spread?.texts.find((t) => t.id === textId);
  if (!spread || !box) return null;
  const tt = strings.text;
  const set = (patch: Partial<Omit<TextBox, 'id'>>, merge?: string): void =>
    useProjectStore.getState().update((p) => updateTextBox(p, spread.id, box.id, patch), { merge });
  const missing = loaded ? missingFonts(props.project, installed) : [];
  const options = families.includes(box.fontFamily) ? families : [box.fontFamily, ...families];
  return (
    <section className="panel-section" data-testid="text-properties">
      <h2 className="section-title">{tt.title}</h2>
      <label className="field">
        <span className="field-label">{tt.font}</span>
        <select
          className="input-sm"
          value={box.fontFamily}
          onChange={(e) => set({ fontFamily: e.target.value })}
          data-testid="text-font"
        >
          {options.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-label">{tt.size}</span>
        <input
          className="input-sm"
          type="number"
          min={4}
          max={400}
          step={0.5}
          value={box.fontSizePt}
          onChange={(e) => Number(e.target.value) > 0 && set({ fontSizePt: Number(e.target.value) })}
          data-testid="text-size"
        />
      </label>
      <label className="field">
        <span className="field-label">{tt.lineHeight}</span>
        <input
          className="input-sm"
          type="number"
          min={0.5}
          max={4}
          step={0.05}
          value={box.lineHeight}
          onChange={(e) => Number(e.target.value) > 0 && set({ lineHeight: Number(e.target.value) })}
          data-testid="text-line-height"
        />
      </label>
      <div className="field">
        <span className="field-label">{tt.align}</span>
        <span className="segmented" role="group" aria-label={tt.align}>
          {(['left', 'center', 'right'] as const).map((a) => (
            <button
              key={a}
              aria-pressed={box.align === a}
              onClick={() => set({ align: a })}
              data-testid={`text-align-${a}`}
            >
              {tt[a]}
            </button>
          ))}
        </span>
      </div>
      <ColourField
        label={tt.colour}
        value={box.color}
        target="text"
        testId="text-colour"
        onChange={(c, merge) => set({ color: c }, merge)}
      />
      {missing.length > 0 && (
        <p className="warning" role="alert" data-testid="font-missing">
          {tt.missing(missing)}
        </p>
      )}
      <p className="hint">{tt.hint}</p>
      <div className="frame-actions">
        <button
          className="button"
          onClick={() => {
            useProjectStore.getState().update((p) => removeTextBox(p, spread.id, box.id));
            useEditorStore.getState().selectText(undefined);
          }}
          data-testid="text-remove"
        >
          {tt.remove}
        </button>
      </div>
    </section>
  );
}
