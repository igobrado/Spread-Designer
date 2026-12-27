import { useMemo, useRef, type JSX } from 'react';
import { frameDpi } from '@shared/albumCheck';
import { slidesOf } from '@shared/carousel';
import { LOW_DPI } from '@shared/layout';
import { drawnLook, MAX_BORDER_MM, MAX_RADIUS_MM, type LookChange } from '@shared/frameLook';
import type { Frame, Photo, Project, Spread } from '@shared/model';
import { setFrameLook } from '@shared/spreadEdit';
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
  deleteCurrentSpread,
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

type Props = { project: Project; canvas: { w: number; h: number } };

/** Right-hand inspector: the selection first, then the open spread's page, background and size. */
export function SpreadProperties(props: Props): JSX.Element | null {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const spread = props.project.spreads[spreadIndex];
  const carousel = slidesOf(props.project) !== undefined;
  if (!spread) return <p className="empty panel-empty">{strings.editor.noSpreads}</p>;
  return (
    <div className="panel-sections">
      <FrameProperties {...props} />
      <StyleSection {...props} />
      <TextProperties {...props} />
      <SelectHint />
      {!carousel && <PageSection {...props} />}
      <BackgroundSection {...props} />
      <PhotoInformation {...props} />
      {!carousel && <SpreadSection {...props} />}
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
            checked={spread.toEdge === true}
            onChange={(e) => setOpenToEdge(e.target.checked, canvas)}
            data-testid="page-to-edge"
          />
          {tp.toEdge}
        </label>
      ) : (
        <p className="hint">{tp.freeHint}</p>
      )}
      {spread.mode === 'grid' && spread.toEdge && (
        <p className="hint">{spread.toEdge === true ? tp.toEdgeHint : tp.someToEdgeHint}</p>
      )}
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
        <dd>{ti.mm(toEdge === true ? 0 : round(props.project.settings.marginMm))}</dd>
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
        className="icon-button icon-button-sm"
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
  const carousel = slidesOf(props.project) !== undefined;
  const album = props.project.settings.background;
  const update = useProjectStore.getState().update;
  return (
    <PanelSection id="background" title={tb.title}>
      {!carousel && (
        <>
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
        </>
      )}
      <ColourField
        label={carousel ? tb.carousel : tb.album}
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
          className="input input-sm"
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
          className="input input-sm"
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
          className="input input-sm"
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
        <span className="tabs tabs-sm" role="group" aria-label={tt.align}>
          {(['left', 'center', 'right'] as const).map((a) => (
            <button
              key={a}
              className="tab"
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
