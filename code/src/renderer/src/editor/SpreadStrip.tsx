import { useEffect, useMemo, useRef, type JSX } from 'react';
import { lowDpiFrames } from '@shared/albumCheck';
import type { Photo, Project } from '@shared/model';
import { strings } from '@shared/strings';
import { useEditorStore } from './editorStore';
import { printedSide } from '@shared/layout';
import { SpreadThumbPaper } from './SpreadThumbPaper';

/** Every spread as a small picture with its number; click to open it (architecture §8). */
export function SpreadStrip(props: { project: Project; canvas: { w: number; h: number } }): JSX.Element {
  const { project, canvas } = props;
  const current = useEditorStore((s) => s.spreadIndex);
  const setSpread = useEditorStore((s) => s.setSpread);
  const listRef = useRef<HTMLOListElement>(null);
  const photos = useMemo(
    () => new Map<string, Photo>(project.photos.map((p) => [p.id, p])),
    [project.photos],
  );
  const low = useMemo(() => new Set(lowDpiFrames(project).map((f) => f.spreadIndex)), [project]);

  useEffect(() => {
    listRef.current?.children[current]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current]);

  return (
    <ol
      ref={listRef}
      className="spread-strip"
      data-testid="spread-strip"
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
      }}
    >
      {project.spreads.map((spread, i) => (
        <li key={spread.id}>
          <button
            className="spread-thumb"
            aria-current={i === current || undefined}
            aria-label={`${strings.editor.spread} ${i + 1}`}
            data-testid="spread-thumb"
            onClick={() => setSpread(i)}
          >
            <span className="spread-thumb-wrap">
              <SpreadThumbPaper
                spread={spread}
                side={printedSide(i, project.spreads.length)}
                photos={photos}
                canvas={canvas}
                background={project.settings.background}
              />
              {low.has(i) && (
                <span
                  className="spread-thumb-warning"
                  title={strings.editor.lowDpi}
                  data-testid="spread-low-dpi"
                />
              )}
            </span>
            <span className="spread-thumb-number">{i + 1}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
