import { useEffect, useRef, type JSX } from 'react';
import type { Photo, Project } from '@shared/model';
import { strings } from '@shared/strings';
import { useEditorStore } from './editorStore';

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
            <span
              className="spread-thumb-paper"
              style={{
                aspectRatio: `${canvas.w} / ${canvas.h}`,
                background: spread.background ?? project.settings.background,
              }}
            >
              {spread.frames.map((f) => {
                const photo = f.photoId ? photos.get(f.photoId) : undefined;
                return (
                  <span
                    key={f.id}
                    className="spread-thumb-frame"
                    style={{
                      left: `${(f.rect.x / canvas.w) * 100}%`,
                      top: `${(f.rect.y / canvas.h) * 100}%`,
                      width: `${(f.rect.w / canvas.w) * 100}%`,
                      height: `${(f.rect.h / canvas.h) * 100}%`,
                    }}
                  >
                    {photo && (
                      <img
                        src={`sdimg://thumb/${photo.quickHash}`}
                        alt=""
                        loading="lazy"
                        draggable={false}
                        style={{ objectPosition: `${f.crop.cx * 100}% ${f.crop.cy * 100}%` }}
                      />
                    )}
                  </span>
                );
              })}
            </span>
            <span className="spread-thumb-number">{i + 1}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
