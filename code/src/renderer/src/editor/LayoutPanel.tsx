import { useEffect, useMemo, useRef, type JSX, type ReactNode } from 'react';
import { applyTemplate, canSaveTemplate, templatesFor } from '@shared/albumEdit';
import type { SpreadCandidate } from '@shared/layout';
import type { Photo, Project, Spread } from '@shared/model';
import { gridContext, spreadSide } from '@shared/spreadEdit';
import { strings } from '@shared/strings';
import { Icon } from '../shell/Icon';
import { applyTemplateToCurrent, applyVariant, removeTemplate, saveCurrentTemplate } from './commands';
import { useEditorStore } from './editorStore';
import { SpreadThumbPaper } from './SpreadThumbPaper';
import { layoutLabel, noLayoutsText, type SpreadLayouts } from './useLayoutChoices';

const t = strings.layouts;

/**
 * Every layout of the open spread, drawn with its photos, in place of the inspector (A4, E10). It
 * stays open while other spreads are opened.
 */
export function LayoutPanel(props: {
  project: Project;
  canvas: { w: number; h: number };
  layouts: SpreadLayouts;
}): JSX.Element {
  const { project, canvas, layouts } = props;
  const { spread, usable, found, all, current } = layouts;
  const list = useRef<HTMLDivElement>(null);
  const photos = useMemo(() => new Map(project.photos.map((p) => [p.id, p])), [project.photos]);
  const templates = usable ? templatesFor(project, spread) : [];
  const canSave = canSaveTemplate(project, spread.id);

  // Whatever chose the layout (a card, the arrows, undo), its card is in view.
  useEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current, spread.id, found]);

  const paper = {
    photos,
    canvas,
    background: spread.background ?? project.settings.background,
    side: spreadSide(project, spread.id),
  };
  const cards = (candidates: readonly SpreadCandidate[], from: number): JSX.Element[] =>
    candidates.map((c, i) => {
      const n = from + i;
      return (
        <button
          key={n}
          className="layout-card"
          aria-pressed={n === current}
          aria-label={layoutLabel(c, n)}
          title={layoutLabel(c, n)}
          onClick={() => applyVariant(c)}
          data-testid="layout-variant"
          data-edge={c.toEdge === true ? 'all' : c.toEdge ? 'some' : 'none'}
        >
          <SpreadThumbPaper spread={drawn(c, photos)} {...paper} />
        </button>
      );
    });

  return (
    <section className="layout-panel" aria-label={t.title} data-testid="layouts">
      <header className="layout-panel-head">
        <h2 className="section-title" data-testid="layouts-status">
          {found ? t.count(all.length) : noLayoutsText(layouts)}
        </h2>
        <button
          className="button button-quiet"
          onClick={() => useEditorStore.getState().toggleLayouts()}
          data-testid="layouts-done"
        >
          {t.done}
        </button>
      </header>
      <div className="layout-groups" ref={list}>
        {templates.length > 0 && (
          <LayoutGroup label={strings.templates.title} testId="templates">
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
          </LayoutGroup>
        )}
        {found && found.inOrder.length > 0 && (
          <LayoutGroup label={t.inOrder} testId="layouts-in-order">
            {cards(found.inOrder, 0)}
          </LayoutGroup>
        )}
        {found && found.rearranged.length > 0 && (
          <LayoutGroup label={t.rearranged} testId="layouts-rearranged">
            {cards(found.rearranged, found.inOrder.length)}
          </LayoutGroup>
        )}
      </div>
      <footer className="layout-panel-foot">
        <button
          className="button button-quiet"
          onClick={saveCurrentTemplate}
          disabled={!canSave}
          title={canSave ? undefined : strings.templates.cannotSave}
          data-testid="template-save"
        >
          <Icon name="plus" />
          {strings.templates.save}
        </button>
      </footer>
    </section>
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

function LayoutGroup(props: { label: string; testId: string; children: ReactNode }): JSX.Element {
  return (
    <div role="group" aria-label={props.label} data-testid={props.testId}>
      <h3 className="layout-group-title">{props.label}</h3>
      <div className="layout-cards">{props.children}</div>
    </div>
  );
}
