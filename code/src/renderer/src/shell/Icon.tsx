import type { JSX } from 'react';

/** Stroke icons on a 24-unit grid; they take the text colour and the size from CSS. */
const PATHS = {
  album: 'M2 5.5c3-1.5 6.5-1.5 10 1 3.5-2.5 7-2.5 10-1v13c-3-1.5-6.5-1.5-10 1-3.5-2.5-7-2.5-10-1zM12 6.5v13',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  sparkle:
    'm12 3 1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8zM19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  close: 'M7 7l10 10M17 7 7 17',
  photosPanel: 'M4 5h16v14H4zM4 14h16',
  sidePanel: 'M4 5h16v14H4zM14 5v14',
  plus: 'M12 5v14M5 12h14',
  folder: 'M3 6h6l2 2.5h10V19H3z',
  minus: 'M5 12h14',
  text: 'M5 5h14M12 5v14M9 19h6',
  layouts: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  guides: 'M4 4h16v16H4zM8 4v16M16 4v16',
  reset: 'M20 12a8 8 0 1 1-2.3-5.7L20 8.5M20 3v5.5h-5.5',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  warning: 'M12 3 2 20h20zM12 10v4M12 17v.5',
  check: 'm5 12 4.5 4.5L19 7',
  info: 'M12 8v.5M12 11v6M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8',
  free: 'M4 4h9v9H4zM11 11h9v9h-9z',
  filter: 'M4 7h16M7 12h10M10 17h4',
  star: 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7v5l3 2',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }): JSX.Element {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
