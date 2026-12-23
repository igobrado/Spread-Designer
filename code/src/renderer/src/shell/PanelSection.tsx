import type { JSX, ReactNode } from 'react';
import { create } from 'zustand';
import { Icon } from './Icon';

/** Sections the user folded or unfolded; kept while the app runs, so changing module does not reset it. */
const useFolds = create<{ open: Record<string, boolean>; set(id: string, open: boolean): void }>((set) => ({
  open: {},
  set: (id, open) => set((s) => ({ open: { ...s.open, [id]: open } })),
}));

/** A titled inspector section that folds. */
export function PanelSection(props: {
  id: string;
  title: string;
  meta?: string;
  startsClosed?: boolean;
  children: ReactNode;
}): JSX.Element {
  const { id } = props;
  const open = useFolds((s) => s.open[id] ?? !props.startsClosed);
  return (
    <section className="panel-section panel-fold" data-testid={id}>
      <h2 className="fold-title">
        <button
          className="fold-button"
          aria-expanded={open}
          onClick={() => useFolds.getState().set(id, !open)}
        >
          {props.title}
          {props.meta && <span className="section-meta">{props.meta}</span>}
          <Icon name="right" />
        </button>
      </h2>
      {open && <div className="fold-body">{props.children}</div>}
    </section>
  );
}
