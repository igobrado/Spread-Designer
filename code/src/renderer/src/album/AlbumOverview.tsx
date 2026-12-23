import { useEffect, useState, type JSX } from 'react';
import type { Photo, Project } from '@shared/model';
import { strings } from '@shared/strings';
import { photoCount } from '@shared/albumEdit';
import { addSpreadAfterCurrent, deleteCurrentSpread, moveSpreadTo } from '../editor/commands';
import { useEditorStore } from '../editor/editorStore';
import { printedSide } from '@shared/layout';
import { SpreadThumbPaper } from '../editor/SpreadThumbPaper';
import { isTyping } from '../lib/keys';

const t = strings.overview;
const SPREAD_DRAG_TYPE = 'application/x-sd-spread';

/** Every spread in a grid (E8): drag to reorder, double-click to open, add and delete. */
export function AlbumOverview(props: { project: Project; canvas: { w: number; h: number } }): JSX.Element {
  const { project, canvas } = props;
  const current = useEditorStore((s) => s.spreadIndex);
  const { setSpread, setModule } = useEditorStore.getState();
  const [drop, setDrop] = useState<{ index: number; side: 'before' | 'after' }>();
  const photos = new Map<string, Photo>(project.photos.map((p) => [p.id, p]));

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteCurrentSpread(canvas);
      } else if (e.key === 'Escape' || e.key === 'Enter') {
        setModule('design');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canvas, setModule]);

  return (
    <div className="overview" data-testid="album-overview">
      <div className="view-toolbar">
        <span className="view-title">{t.title}</span>
        <span className="hint">{t.hint}</span>
        <span className="spacer" />
        <button className="button" onClick={() => addSpreadAfterCurrent(canvas)} data-testid="overview-add">
          {t.addSpread}
        </button>
        <button
          className="button"
          onClick={() => deleteCurrentSpread(canvas)}
          disabled={project.spreads.length === 0}
          data-testid="overview-delete"
        >
          {t.deleteSpread}
        </button>
      </div>
      {project.spreads.length === 0 && <p className="empty">{t.empty}</p>}
      <ol className="overview-grid">
        {project.spreads.map((spread, i) => (
          <li
            key={spread.id}
            data-drop={drop?.index === i ? drop.side : undefined}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(SPREAD_DRAG_TYPE)) return;
              e.preventDefault();
              const box = e.currentTarget.getBoundingClientRect();
              const side = e.clientX < box.left + box.width / 2 ? 'before' : 'after';
              if (drop?.index !== i || drop.side !== side) setDrop({ index: i, side });
            }}
            onDrop={(e) => {
              const from = Number(e.dataTransfer.getData(SPREAD_DRAG_TYPE));
              if (!drop || Number.isNaN(from)) return;
              e.preventDefault();
              let to = drop.side === 'before' ? drop.index : drop.index + 1;
              if (from < to) to -= 1;
              setDrop(undefined);
              if (from !== to) moveSpreadTo(from, to, canvas);
            }}
          >
            <button
              className="overview-spread"
              draggable
              aria-current={i === current || undefined}
              aria-label={`${strings.editor.spread} ${i + 1}`}
              data-testid="overview-spread"
              data-spread-id={spread.id}
              onDragStart={(e) => {
                e.dataTransfer.setData(SPREAD_DRAG_TYPE, String(i));
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => setDrop(undefined)}
              onClick={() => setSpread(i)}
              onDoubleClick={() => {
                setSpread(i);
                setModule('design');
              }}
            >
              <SpreadThumbPaper
                spread={spread}
                side={printedSide(i, project.spreads.length, project.settings)}
                photos={photos}
                canvas={canvas}
                background={project.settings.background}
              />
              <span className="overview-caption">
                <span>{i + 1}</span>
                <span>{t.photos(photoCount(spread))}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
