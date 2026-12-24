import { useEffect, useMemo, useRef, useState, type JSX, type ReactNode } from 'react';
import { applyTemplate, canSaveTemplate, templatesFor } from '@shared/albumEdit';
import type { LayoutChoices, SpreadCandidate } from '@shared/layout';
import type { Photo, Project, Spread, ToEdge } from '@shared/model';
import { gridContext, spreadSide } from '@shared/spreadEdit';
import { strings } from '@shared/strings';
import { Icon } from '../shell/Icon';
import {
  applyTemplateToCurrent,
  applyVariant,
  choicesKey,
  currentVariant,
  cycleVariant,
  loadChoices,
  removeTemplate,
  saveCurrentTemplate,
} from './commands';
import { useEditorStore } from './editorStore';
import { SpreadThumbPaper } from './SpreadThumbPaper';

const t = strings.layouts;

type Props = { project: Project; canvas: { w: number; h: number } };

/** While layouts are being found: the rows keep their place, so the spread below does not jump. */
const NONE: LayoutChoices = { inOrder: [], rearranged: [] };

const edgeText = (toEdge: ToEdge | undefined): string =>
  toEdge === true ? t.allToEdge : toEdge ? t.someToEdge : t.wholePhotos;

/** Above the spread: its layouts drawn small, and arrows that step through them (A4, E10). */
export function LayoutBrowser({ project, canvas }: Props): JSX.Element | null {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const open = useEditorStore((s) => s.layoutsShown);
  const spread = project.spreads[spreadIndex];
  const [state, setState] = useState<{ key: string; found: LayoutChoices }>();
  const usable = Boolean(spread?.mode === 'grid' && spread.tree);
  const key = spread && usable ? choicesKey(project, spread) : '';

  useEffect(() => {
    if (!key) return;
    let live = true;
    void loadChoices(canvas).then((found) => {
      if (live && found) setState({ key, found });
    });
    return () => {
      live = false;
    };
  }, [key, canvas]);

  if (!spread) return null;
  const found = state?.key === key ? state.found : undefined;
  const count = found ? found.inOrder.length + found.rearranged.length : 0;
  const canSave = canSaveTemplate(project, spread.id);
  return (
    <section className="layout-browser" aria-label={t.title} data-testid="layouts">
      {open && usable && (
        <LayoutRows project={project} canvas={canvas} spread={spread} found={found ?? NONE} />
      )}
      <div className="layout-bar">
        <span className="layout-bar-side" data-testid="layouts-status">
          {!usable
            ? spread.mode === 'free'
              ? t.free
              : t.empty
            : found
              ? t.found(spreadIndex + 1, count)
              : t.loading}
        </span>
        <button
          className="icon-button icon-button-sm"
          aria-label={strings.actions['layout.prevVariant']}
          title={strings.actions['layout.prevVariant']}
          disabled={count < 2}
          onClick={() => void cycleVariant(-1, canvas)}
          data-testid="layout-prev"
        >
          <Icon name="left" />
        </button>
        <button
          className="icon-button icon-button-sm"
          aria-label={open ? t.hide : t.show}
          title={open ? t.hide : t.show}
          aria-expanded={open}
          onClick={() => useEditorStore.getState().toggleLayouts()}
          data-testid="layouts-toggle"
        >
          <Icon name="layouts" />
        </button>
        <button
          className="icon-button icon-button-sm"
          aria-label={strings.actions['layout.nextVariant']}
          title={strings.actions['layout.nextVariant']}
          disabled={count < 2}
          onClick={() => void cycleVariant(1, canvas)}
          data-testid="layout-next"
        >
          <Icon name="right" />
        </button>
        <span className="layout-bar-side layout-bar-end">
          <button
            className="button button-quiet"
            onClick={saveCurrentTemplate}
            disabled={!canSave}
            title={canSave ? undefined : strings.templates.cannotSave}
            data-testid="template-save"
          >
            {strings.templates.save}
          </button>
        </span>
      </div>
    </section>
  );
}

function LayoutRows(props: Props & { spread: Spread; found: LayoutChoices }): JSX.Element {
  const { project, canvas, spread, found } = props;
  const photos = useMemo(() => new Map(project.photos.map((p) => [p.id, p])), [project.photos]);
  const templates = templatesFor(project, spread);
  const current = currentVariant(spread, [...found.inOrder, ...found.rearranged]);
  const paper = {
    photos,
    canvas,
    background: spread.background ?? project.settings.background,
    side: spreadSide(project, spread.id),
  };
  const cards = (list: SpreadCandidate[], from: number): JSX.Element[] =>
    list.map((c, i) => {
      const n = from + i;
      const label = `${t.layoutN(n + 1)} · ${edgeText(c.toEdge)}`;
      return (
        <button
          key={n}
          className="layout-card"
          aria-pressed={n === current}
          aria-label={label}
          title={label}
          onClick={() => applyVariant(c)}
          data-testid="layout-variant"
          data-edge={c.toEdge === true ? 'all' : c.toEdge ? 'some' : 'none'}
        >
          <SpreadThumbPaper spread={drawn(c, photos)} {...paper} />
        </button>
      );
    });
  return (
    <div className="layout-rows">
      {templates.length > 0 && (
        <LayoutRow label={strings.templates.title} testId="templates">
          {templates.map((tpl) => {
            const applied = applyTemplate(
              project,
              spread.id,
              tpl.id,
              gridContext(project, canvas, spread.id),
            );
            const preview = applied.spreads.find((s) => s.id === spread.id) ?? spread;
            return (
              <span key={tpl.id} className="layout-saved" data-testid="template-item">
                <button
                  className="layout-card"
                  aria-label={`${strings.templates.apply}: ${tpl.name}`}
                  title={tpl.name}
                  onClick={() => applyTemplateToCurrent(tpl.id, canvas)}
                  data-testid="template-apply"
                >
                  <SpreadThumbPaper spread={{ ...preview, texts: [] }} {...paper} />
                </button>
                <button
                  className="icon-button icon-button-sm layout-saved-delete"
                  aria-label={`${strings.templates.delete}: ${tpl.name}`}
                  title={`${strings.templates.delete}: ${tpl.name}`}
                  onClick={() => removeTemplate(tpl.id)}
                  data-testid="template-delete"
                >
                  <Icon name="close" />
                </button>
              </span>
            );
          })}
        </LayoutRow>
      )}
      <LayoutRow label={t.rearranged} testId="layouts-rearranged">
        {cards(found.rearranged, found.inOrder.length)}
      </LayoutRow>
      <LayoutRow label={t.inOrder} testId="layouts-in-order">
        {cards(found.inOrder, 0)}
      </LayoutRow>
    </div>
  );
}

/** The candidate as a spread, to draw it with the spread's own photos. */
function drawn(c: SpreadCandidate, photos: ReadonlyMap<string, Photo>): Spread {
  const frames = Object.entries(c.rects).flatMap(([id, rect]) =>
    photos.has(id)
      ? [{ id, photoId: id, rect, crop: c.crops[id] ?? { zoom: 1, cx: 0.5, cy: 0.5, rotation: 0 } }]
      : [],
  );
  return { id: 'preview', mode: 'grid', frames, texts: [] };
}

/** One row of layouts that scrolls sideways; the chosen one is kept in view. */
function LayoutRow(props: { label: string; testId: string; children: ReactNode }): JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const chosen = useRef<Element | null>(null);
  const [ends, setEnds] = useState({ left: false, right: false });

  const measure = (): void => {
    const el = list.current;
    if (!el) return;
    const next = { left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 };
    setEnds((e) => (e.left === next.left && e.right === next.right ? e : next));
  };
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      chosen.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      measure();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // After every draw: the cards may be others, or another one may be the current layout.
  useEffect(() => {
    const card = list.current?.querySelector('[aria-pressed="true"]') ?? null;
    if (card && card !== chosen.current) card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    chosen.current = card;
    measure();
  });

  const page = (direction: 1 | -1): void => {
    const el = list.current;
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
  };
  return (
    <div className="layout-row" role="group" aria-label={props.label} data-testid={props.testId}>
      <span className="layout-row-label">{props.label}</span>
      <button
        className="icon-button icon-button-sm"
        aria-label={t.scrollBack(props.label)}
        disabled={!ends.left}
        onClick={() => page(-1)}
      >
        <Icon name="left" />
      </button>
      <div className="layout-list" ref={list} onScroll={measure}>
        {props.children}
      </div>
      <button
        className="icon-button icon-button-sm"
        aria-label={t.scrollOn(props.label)}
        disabled={!ends.right}
        onClick={() => page(1)}
      >
        <Icon name="right" />
      </button>
    </div>
  );
}
