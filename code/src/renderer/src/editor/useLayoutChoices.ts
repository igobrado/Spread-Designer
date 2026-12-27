import { useEffect, useState } from 'react';
import type { LayoutChoices, SpreadCandidate } from '@shared/layout';
import type { Project, Spread, ToEdge } from '@shared/model';
import { strings } from '@shared/strings';
import { choicesKey, currentVariant, loadChoices } from './commands';
import { useEditorStore } from './editorStore';

const t = strings.layouts;

export interface SpreadLayouts {
  spread: Spread;
  /** Layouts are for grid spreads with photos on them. */
  usable: boolean;
  /** Undefined while they are being found. */
  found: LayoutChoices | undefined;
  /** Both groups in the order they are numbered. */
  all: readonly SpreadCandidate[];
  /** Index in `all` of the layout the spread has now, or -1. */
  current: number;
}

/** The layouts of the open spread, found again when what they depend on changes (A4). */
export function useLayoutChoices(
  project: Project,
  canvas: { w: number; h: number } | undefined,
): SpreadLayouts | undefined {
  const spreadIndex = useEditorStore((s) => s.spreadIndex);
  const [state, setState] = useState<{ key: string; found: LayoutChoices }>();
  const spread = project.spreads[spreadIndex];
  const usable = Boolean(spread?.mode === 'grid' && spread.tree);
  const key = spread && usable ? choicesKey(project, spread) : '';

  useEffect(() => {
    if (!key || !canvas) return;
    let live = true;
    void loadChoices(canvas).then((found) => {
      if (live && found) setState((now) => (now?.key === key ? now : { key, found }));
    });
    return () => {
      live = false;
    };
  }, [key, canvas]);

  if (!spread) return undefined;
  const found = usable && state?.key === key ? state.found : undefined;
  const all = found ? [...found.inOrder, ...found.rearranged] : [];
  return { spread, usable, found, all, current: currentVariant(spread, all) };
}

const edgeText = (toEdge: ToEdge | undefined): string =>
  toEdge === true ? t.allToEdge : toEdge ? t.someToEdge : t.wholePhotos;

/** What a layout is called: its number and what reaches the page edge. */
export const layoutLabel = (c: SpreadCandidate, index: number): string =>
  `${t.layoutN(index + 1)} · ${edgeText(c.toEdge)}`;

/** Why there are no layouts to show, or that they are still being found. */
export const noLayoutsText = ({ spread, usable }: SpreadLayouts): string =>
  usable ? t.loading : spread.mode === 'free' ? t.free : t.empty;
