import { useEffect, useRef, type JSX } from 'react';
import type { Photo, Project } from '@shared/model';
import { strings } from '@shared/strings';
import { useEditorStore } from './editorStore';
import { SpreadThumbPaper } from './SpreadThumbPaper';

/** Bottom strip: every spread as a small picture; click to open it (architecture §8). */
export function SpreadStrip(props: { project: Project; canvas: { w: number; h: number } }): JSX.Element {
  const { project, canvas } = props;
  const current = useEditorStore((s) => s.spreadIndex);
  const setSpread = useEditorStore((s) => s.setSpread);
  const listRef = useRef<HTMLOListElement>(null);
  const photos = new Map<string, Photo>(project.photos.map((p) => [p.id, p]));

  useEffect(() => {
    listRef.current?.children[current]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current]);

  return (
    <ol ref={listRef} className="spread-strip" data-testid="spread-strip">
      {project.spreads.map((spread, i) => (
        <li key={spread.id}>
          <button
            className="spread-thumb"
            aria-current={i === current || undefined}
            aria-label={`${strings.editor.spread} ${i + 1}`}
            data-testid="spread-thumb"
            onClick={() => setSpread(i)}
          >
            <SpreadThumbPaper
              spread={spread}
              photos={photos}
              canvas={canvas}
              background={project.settings.background}
            />
            <span className="spread-thumb-number">{i + 1}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
