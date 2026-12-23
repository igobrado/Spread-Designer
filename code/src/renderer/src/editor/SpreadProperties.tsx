import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { frameDpi } from '@shared/albumCheck';
import { LOW_DPI, type SpreadCandidate } from '@shared/layout';
import { drawnLook, MAX_BORDER_MM, MAX_RADIUS_MM, type LookChange } from '@shared/frameLook';
import type { Frame, Photo, Project, Spread } from '@shared/model';
import { setFrameLook, spreadSide } from '@shared/spreadEdit';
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
import { Icon } from '../shell/Icon';
import { PanelSection } from '../shell/PanelSection';
import {
  addSpreadAfterCurrent,
  applyTemplateToCurrent,
  applyVariant,
  currentVariant,
  deleteCurrentSpread,
  loadVariants,
  removeTemplate,
  saveCurrentTemplate,
  setEndFull,
  setOpenToEdge,
  moveSelectedLayer,
  removeSelectedFrame,
  toggleSelectedLock,
} from './commands';
import { CropPanel } from './CropPanel';
import { type EyedropperTarget, useEditorStore } from './editorStore';
import { newGestureKey } from './gestures';

const t = strings.frame;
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
      <StyleSection {...props} />
      <TextProperties {...props} />
      <SelectHint />
      <PageSection {...props} />
      <LayoutsSection {...props} />
      <BackgroundSection {...props} />
      <PhotoInformation {...props} />
      <SpreadSection {...props} />
    </div>
  );
}

/** With nothing selected: where the photo controls will be. */
function SelectHint(): JSX.Element | null {
  const none = useEditorStore((s) => !s.selectedFrameId && !s.selectedTextId);
  if (!none) return null;
  return (
    <section className="panel-section">
      <p className="hint">{strings.inspector.selectHint}</p>
    </section>
  );
}

/** How much of the paper the open spread uses: to the edge, and both pages at the album's ends. */
function PageSection({ project, canvas }: Props): JSX.Element | null {
  const index = useEditorStore((s) => s.spreadIndex);
  const spread = project.spreads[index];
  if (!spread) return null;
  const tp = strings.page;
  const end = index === 0 ? 'first' : index === project.spreads.length - 1 ? 'last' : undefined;
  const full = end === 'first' ? project.settings.firstSpreadFull : project.settings.lastSpreadFull;
  return (
    <PanelSection id="page" title={tp.title}>
      {spread.mode === 'grid' ? (
        <label className="field-inline">
          <input
            type="checkbox"
            checked={Boolean(spread.toEdge)}
            onChange={(e) => setOpenToEdge(e.target.checked, canvas)}
            data-testid="page-to-edge"
          />
          {tp.toEdge}
        </label>
      ) : (
        <p className="hint">{tp.freeHint}</p>
      )}
      {spread.mode === 'grid' && spread.toEdge && <p className="hint">{tp.toEdgeHint}</p>}
      {end && (
        <label className="field-inline">
          <input
            type="checkbox"
            checked={Boolean(full)}
            onChange={(e) => setEndFull(end, e.target.checked, canvas)}
            data-testid="page-both"
          />
          {end === 'first' ? tp.firstBoth : tp.lastBoth}
        </label>
      )}
    </PanelSection>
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
    ? `${spread.id}:${spread.mode}:${photoIds.join('|')}@${JSON.stringify(project.settings)}@${spreadSide(project, spread.id)}@${Boolean(spread.toEdge)}`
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
    <PanelSection id="layouts" title={ti.layouts} meta={ti.photosOnSpread(photoIds.length)}>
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
      <SavedLayouts {...props} />
    </PanelSection>
  );
}

/** Size and margin of the open spread; add or delete spreads (E8). */
function SpreadSection(props: Props): JSX.Element {
  const toEdge = useEditorStore((s) => props.project.spreads[s.spreadIndex]?.toEdge);
  const ti = strings.inspector;
  const round = (v: number): number => Math.round(v * 10) / 10;
  return (
    <PanelSection id="spread-size" title={ti.spread} startsClosed>
      <dl className="info-list">
        <dt>{ti.size}</dt>
        <dd>{ti.sizeMm(round(props.canvas.w), round(props.canvas.h))}</dd>
        <dt>{ti.margin}</dt>
        <dd>{ti.mm(toEdge ? 0 : round(props.project.settings.marginMm))}</dd>
      </dl>
      <div className="frame-actions">
        <button className="button" onClick={() => addSpreadAfterCurrent(props.canvas)}>
          {strings.actions['album.addSpread']}
        </button>
        <button className="button" onClick={() => deleteCurrentSpread(props.canvas)}>
          {strings.actions['album.deleteSpread']}
        </button>
      </div>
    </PanelSection>
  );
}

/** The selected frame and its photo, if there is one on the open spread. */
function useSelection(project: Project): { spread: Spread; frame: Frame; photo: Photo } | undefined {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const frameId = useEditorStore((s) => s.selectedFrameId);
  const spread = project.spreads[spreadIndex];
  const frame = spread?.frames.find((f) => f.id === frameId);
  const photo = frame?.photoId ? project.photos.find((p) => p.id === frame.photoId) : undefined;
  return spread && frame && photo ? { spread, frame, photo } : undefined;
}

/** The selected photo: crop (E4), remove, layers and lock (E5). */
function FrameProperties({ project, canvas }: Props): JSX.Element | null {
  const selection = useSelection(project);
  if (!selection) return null;
  const { spread, frame, photo } = selection;
  return (
    <section className="panel-section crop-panel" data-testid="frame-properties">
      <CropPanel key={frame.id} spreadId={spread.id} frame={frame} photo={photo} />
      <button
        className="button"
        onClick={() => removeSelectedFrame(canvas)}
        disabled={frame.locked}
        data-testid="frame-remove"
      >
        <Icon name="trash" />
        {t.remove}
      </button>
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

/** Black and white, border and rounded corners of the selected frame (E12, T5). */
function StyleSection({ project }: Props): JSX.Element | null {
  const selection = useSelection(project);
  const picking = useEditorStore((s) => s.eyedropper === 'border');
  const merge = useRef('');
  if (!selection) return null;
  const { spread, frame } = selection;
  const ts = strings.style;
  const look = drawnLook(frame);
  const change = (next: LookChange, key?: string): void =>
    useProjectStore
      .getState()
      .update((p) => setFrameLook(p, spread.id, frame.id, next), key ? { merge: key } : {});
  const startGesture = (): void => {
    merge.current = newGestureKey('style');
  };
  // Rounder than half the short side changes nothing.
  const half = Math.ceil(Math.min(frame.rect.w, frame.rect.h) / 2);
  const slider = (
    name: 'borderMm' | 'radiusMm',
    labels: { label: string; reset: string },
    max: number,
    step: number,
  ): JSX.Element => (
    <>
      <label className="field-label" htmlFor={`style-${name}`}>
        {labels.label}
      </label>
      <input
        id={`style-${name}`}
        type="range"
        min={0}
        max={max}
        step={step}
        value={look[name]}
        onPointerDown={startGesture}
        onKeyDown={startGesture}
        onChange={(e) => change({ [name]: Number(e.target.value) }, merge.current)}
        data-testid={`style-${name}`}
      />
      <span className="crop-value">{strings.inspector.mm(Math.round(look[name] * 10) / 10)}</span>
      <button
        className="icon-button icon-button-sm"
        aria-label={labels.reset}
        title={labels.reset}
        disabled={look[name] === 0}
        onClick={() => change({ [name]: 0 })}
      >
        <Icon name="close" />
      </button>
    </>
  );
  return (
    <PanelSection id="style" title={ts.title}>
      <label className="field-inline">
        <input
          type="checkbox"
          checked={look.bw}
          onChange={(e) => change({ bw: e.target.checked })}
          data-testid="style-bw"
        />
        {ts.bw}
      </label>
      <div className="crop-sliders">
        {slider('borderMm', { label: ts.border, reset: ts.resetBorder }, MAX_BORDER_MM, 0.5)}
        {slider(
          'radiusMm',
          { label: ts.corners, reset: ts.resetCorners },
          Math.min(MAX_RADIUS_MM, half),
          0.5,
        )}
      </div>
      {look.borderMm > 0 && (
        <ColourField
          label={ts.borderColour}
          value={look.borderColor}
          target="border"
          testId="style-border-colour"
          onChange={(c, key) => change({ borderColor: c }, key)}
        />
      )}
      {picking && <p className="hint">{strings.background.picking}</p>}
    </PanelSection>
  );
}

/** Size, print resolution and use of the selected photo. */
function PhotoInformation({ project }: Props): JSX.Element | null {
  const selection = useSelection(project);
  const photoId = selection?.photo.id;
  const uses = useMemo(
    () => project.spreads.flatMap((s) => s.frames).filter((f) => f.photoId === photoId).length,
    [project.spreads, photoId],
  );
  if (!selection) return null;
  const { frame, photo } = selection;
  const ti = strings.inspector;
  const ppi = frameDpi(frame, photo);
  return (
    <PanelSection id="photo-information" title={ti.photoInfo}>
      <dl className="info-list">
        <dt>{ti.frame}</dt>
        <dd>{ti.sizeMm(Math.round(frame.rect.w), Math.round(frame.rect.h))}</dd>
        <dt>{ti.effectivePpi}</dt>
        <dd
          className={ppi < LOW_DPI ? 'dpi-low' : undefined}
          title={ti.effectivePpiHint}
          data-testid="effective-ppi"
        >
          {ppi}
        </dd>
        <dt>{ti.dimensions}</dt>
        <dd>{strings.library.sizePx(photo.widthPx, photo.heightPx)}</dd>
        <dt>{ti.used}</dt>
        <dd>{ti.usedTimes(uses)}</dd>
      </dl>
    </PanelSection>
  );
}

/** Saved layouts (E10): save the open spread's layout, apply one with the same photo count. */
function SavedLayouts(props: Props): JSX.Element | null {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spread = props.project.spreads[spreadIndex];
  if (!spread) return null;
  const tt = strings.templates;
  const count = photoCount(spread);
  const templates = templatesFor(props.project, spread);
  return (
    <div className="saved-layouts" data-testid="templates">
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
        ) : null)}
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
  );
}

/** A colour field with an eyedropper button that picks the colour from a photo (T2). */
function ColourField(props: {
  label: string;
  value: string;
  target: EyedropperTarget;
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
    <PanelSection id="background" title={tb.title}>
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
    </PanelSection>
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
