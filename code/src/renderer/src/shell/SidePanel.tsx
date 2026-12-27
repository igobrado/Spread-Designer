import type { JSX, ReactNode } from 'react';

/** A panel at the side of the window: filters on the left, details on the right. */
export function SidePanel(props: {
  side: 'left' | 'right';
  label: string;
  testId: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <aside className={`panel panel-${props.side}`} aria-label={props.label} data-testid={props.testId}>
      {props.children}
    </aside>
  );
}
