import type { JSX } from 'react';
import { slidesOf } from '@shared/carousel';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { Icon, type IconName } from '../shell/Icon';
import { addTextToSpread, changeSlides, toggleSpreadMode } from './commands';
import { useEditorStore } from './editorStore';
import { canvasView } from './canvasView';

const tt = strings.toolbar;
const te = strings.editor;
const tc = strings.carousel;

function IconButton(props: {
  icon: IconName;
  label: string;
  onClick(): void;
  disabled?: boolean;
}): JSX.Element {
  return (
    <button
      className="icon-button"
      aria-label={props.label}
      title={props.label}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      <Icon name={props.icon} />
    </button>
  );
}

/** Above the spread: layout mode, text, spread navigation, guides and zoom (E5, E6, G4). */
export function CanvasToolbar(props: {
  project: Project;
  canvas: { w: number; h: number };
  /** Fewest and most slides a carousel may have. */
  slideRange: { min: number; max: number } | undefined;
}): JSX.Element {
  const { project, canvas } = props;
  const index = useEditorStore((s) => s.spreadIndex);
  const guides = useEditorStore((s) => s.guides);
  const count = project.spreads.length;
  const slides = slidesOf(project);
  const range = props.slideRange;
  const spread = project.spreads[Math.min(index, count - 1)];
  const step = (d: number): void => useEditorStore.getState().step(d, count);
  const setMode = (mode: 'grid' | 'free'): void => {
    if (spread && spread.mode !== mode) void toggleSpreadMode(canvas);
  };
  return (
    <div className="view-toolbar" role="toolbar" aria-label={tt.label}>
      {spread && (
        <>
          {!slides && (
            <span className="tabs tabs-sm" role="group" aria-label={te.layout}>
              <button
                className="tab"
                aria-pressed={spread.mode === 'grid'}
                onClick={() => setMode('grid')}
                data-testid="mode-grid"
              >
                {te.grid}
              </button>
              <button
                className="tab"
                aria-pressed={spread.mode === 'free'}
                onClick={() => setMode('free')}
                data-testid="mode-free"
              >
                {te.free}
              </button>
            </span>
          )}
          <button className="button button-quiet" onClick={() => addTextToSpread(canvas)}>
            <Icon name="text" />
            {tt.addText}
          </button>
        </>
      )}
      <span className="spacer" />
      {slides && range && (
        <span className="spread-nav">
          <IconButton
            icon="minus"
            label={tc.removeSlide}
            onClick={() => changeSlides(-1, canvas)}
            disabled={slides <= range.min}
          />
          <span className="spread-nav-label" data-testid="slide-count">
            <strong>{tc.count(slides)}</strong>
          </span>
          <IconButton
            icon="plus"
            label={tc.addSlide}
            onClick={() => changeSlides(1, canvas)}
            disabled={slides >= range.max}
          />
        </span>
      )}
      {!slides && count > 0 && (
        <span className="spread-nav">
          <IconButton
            icon="left"
            label={strings.actions['view.prevSpread']}
            onClick={() => step(-1)}
            disabled={index <= 0}
          />
          <span className="spread-nav-label" data-testid="spread-position">
            <strong>{tt.spread(Math.min(index, count - 1) + 1)}</strong> {tt.spreadOf(count)}
          </span>
          <IconButton
            icon="right"
            label={strings.actions['view.nextSpread']}
            onClick={() => step(1)}
            disabled={index >= count - 1}
          />
        </span>
      )}
      <span className="spacer" />
      <button
        className="tab tab-solo"
        aria-pressed={guides}
        onClick={() => useEditorStore.getState().toggleGuides()}
        data-testid="toggle-guides"
      >
        <Icon name="guides" />
        {tt.guides}
      </button>
      <span className="toolbar-separator" />
      <IconButton
        icon="minus"
        label={strings.actions['view.zoomOut']}
        onClick={() => canvasView.zoomOut?.()}
      />
      <button
        className="button button-quiet"
        onClick={() => canvasView.fit?.()}
        title={strings.actions['view.zoomFit']}
      >
        {tt.fit}
      </button>
      <IconButton icon="plus" label={strings.actions['view.zoomIn']} onClick={() => canvasView.zoomIn?.()} />
    </div>
  );
}
