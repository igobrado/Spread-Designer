import type { JSX } from 'react';
import { slidesOf } from '@shared/carousel';
import { printedPages, type SpreadCandidate } from '@shared/layout';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { Icon, type IconName } from '../shell/Icon';
import { canvasView } from './canvasView';
import { applyVariant, changeSlides, cycleVariant } from './commands';
import { useEditorStore } from './editorStore';
import { layoutLabel, noLayoutsText, type SpreadLayouts } from './useLayoutChoices';

const tt = strings.toolbar;
const tl = strings.layouts;
const tc = strings.carousel;

type Canvas = { w: number; h: number };

/** Layouts drawn beside the spread number; the button after them opens all of them. */
const QUICK = 5;

function IconButton(props: {
  icon: IconName;
  label: string;
  onClick(): void;
  disabled?: boolean;
  testId?: string;
}): JSX.Element {
  return (
    <button
      className="icon-button icon-button-sm"
      aria-label={props.label}
      title={props.label}
      onClick={props.onClick}
      disabled={props.disabled}
      data-testid={props.testId}
    >
      <Icon name={props.icon} />
    </button>
  );
}

/** Above the spread: which one it is, its layouts and the zoom (A4, E8, G4). */
export function SpreadHead(props: {
  project: Project;
  canvas: Canvas;
  /** Undefined on a carousel, which has none. */
  layouts: SpreadLayouts | undefined;
  /** Fewest and most slides a carousel may have. */
  slideRange: { min: number; max: number } | undefined;
}): JSX.Element {
  const { project, canvas } = props;
  const slides = slidesOf(project);
  return (
    <div className="view-head spread-head" role="toolbar" aria-label={tt.view}>
      {slides ? (
        <SlideCount slides={slides} range={props.slideRange} canvas={canvas} />
      ) : (
        <SpreadPosition project={project} />
      )}
      {props.layouts && <QuickLayouts layouts={props.layouts} canvas={canvas} />}
      <div className="view-head-end">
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
        <IconButton
          icon="plus"
          label={strings.actions['view.zoomIn']}
          onClick={() => canvasView.zoomIn?.()}
        />
      </div>
    </div>
  );
}

function SpreadPosition({ project }: { project: Project }): JSX.Element {
  const count = project.spreads.length;
  const index = Math.min(
    useEditorStore((s) => s.spreadIndex),
    count - 1,
  );
  const step = (d: number): void => useEditorStore.getState().step(d, count);
  return (
    <div className="big-count">
      <span className="big-count-text" data-testid="spread-position">
        <span className="visually-hidden">{strings.editor.spread} </span>
        <strong className="big-number">{index + 1}</strong>
        <span className="big-count-of"> {tt.spreadOf(count)}</span>
      </span>
      <span className="big-count-note">
        {strings.dock.pages(printedPages(index, count, project.settings))}
      </span>
      <span className="big-count-steps">
        <IconButton
          icon="left"
          label={strings.actions['view.prevSpread']}
          onClick={() => step(-1)}
          disabled={index <= 0}
        />
        <IconButton
          icon="right"
          label={strings.actions['view.nextSpread']}
          onClick={() => step(1)}
          disabled={index >= count - 1}
        />
      </span>
    </div>
  );
}

function SlideCount(props: {
  slides: number;
  range: { min: number; max: number } | undefined;
  canvas: Canvas;
}): JSX.Element {
  const { slides, range, canvas } = props;
  return (
    <div className="big-count">
      <span className="big-count-text" data-testid="slide-count">
        <strong className="big-number">{slides}</strong>
        <span className="big-count-of"> {tc.slidesWord}</span>
      </span>
      {range && (
        <span className="big-count-steps">
          <IconButton
            icon="minus"
            label={tc.removeSlide}
            onClick={() => changeSlides(-1, canvas)}
            disabled={slides <= range.min}
          />
          <IconButton
            icon="plus"
            label={tc.addSlide}
            onClick={() => changeSlides(1, canvas)}
            disabled={slides >= range.max}
          />
        </span>
      )}
    </div>
  );
}

/** The layouts around the current one, arrows that step through them, and the button for all. */
function QuickLayouts({ layouts, canvas }: { layouts: SpreadLayouts; canvas: Canvas }): JSX.Element {
  const open = useEditorStore((s) => s.layoutsShown);
  const { all, current, found } = layouts;
  const from = Math.max(0, Math.min(current - Math.floor(QUICK / 2), all.length - QUICK));
  return (
    <div className="quick-layouts" role="group" aria-label={tl.title}>
      {found ? (
        <>
          <IconButton
            icon="left"
            label={strings.actions['layout.prevVariant']}
            disabled={all.length < 2}
            onClick={() => void cycleVariant(-1, canvas)}
            testId="layout-prev"
          />
          <span className="quick-list">
            {all.slice(from, from + QUICK).map((c, i) => (
              <button
                key={from + i}
                className="quick-layout"
                aria-pressed={from + i === current}
                aria-label={layoutLabel(c, from + i)}
                title={layoutLabel(c, from + i)}
                onClick={() => applyVariant(c)}
                data-testid="layout-quick"
              >
                <LayoutBlocks candidate={c} canvas={canvas} />
              </button>
            ))}
          </span>
          <IconButton
            icon="right"
            label={strings.actions['layout.nextVariant']}
            disabled={all.length < 2}
            onClick={() => void cycleVariant(1, canvas)}
            testId="layout-next"
          />
        </>
      ) : (
        <span className="quick-note" title={noLayoutsText(layouts)}>
          {noLayoutsText(layouts)}
        </span>
      )}
      <button
        className="button quick-all"
        aria-expanded={open}
        title={open ? tl.hide : tl.show}
        onClick={() => useEditorStore.getState().toggleLayouts()}
        data-testid="layouts-toggle"
      >
        <Icon name="layouts" />
        {!found ? tl.title : current < 0 ? tl.count(all.length) : tl.position(current + 1, all.length)}
      </button>
    </div>
  );
}

/** A layout as plain blocks: at this size its shape says more than the photos. */
function LayoutBlocks(props: { candidate: SpreadCandidate; canvas: Canvas }): JSX.Element {
  const { candidate, canvas } = props;
  return (
    <svg className="layout-blocks" viewBox={`0 0 ${canvas.w} ${canvas.h}`} aria-hidden="true">
      {Object.entries(candidate.rects).map(([id, r]) => (
        <rect key={id} x={r.x} y={r.y} width={r.w} height={r.h} />
      ))}
    </svg>
  );
}
