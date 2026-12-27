import { memo, type JSX, type MouseEvent } from 'react';
import type { Photo } from '@shared/model';
import { fileName } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { PHOTO_DRAG_TYPE } from '../editor/gestures';
import { useBrowserStore } from './browserStore';
import { useFileStore } from './fileOps';

const tp = strings.photos;

function HeroFlag(): JSX.Element {
  return (
    <svg className="thumb-hero-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 1.5v13M3 2.5h9l-2 3 2 3H3" fill="currentColor" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** Development aid (task 08): outlines detected faces over the thumbnail. */
function FaceBoxes({ photo }: { photo: Photo }): JSX.Element {
  const landscape = photo.widthPx >= photo.heightPx;
  return (
    <div
      className="thumb-faces"
      data-testid="face-boxes"
      style={{
        aspectRatio: `${photo.widthPx} / ${photo.heightPx}`,
        ...(landscape ? { width: '100%' } : { height: '100%' }),
      }}
    >
      {photo.faces.map((f, i) => (
        <span
          key={i}
          className="thumb-face"
          style={{
            left: `${f.x * 100}%`,
            top: `${f.y * 100}%`,
            width: `${f.w * 100}%`,
            height: `${f.h * 100}%`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * One photo in Design or the library grid: drag it onto a spread, click to select (P4–P6).
 * Memoized: scrolling re-renders the grid, and unchanged cells must cost nothing.
 */
export const PhotoCell = memo(function PhotoCell(props: {
  photo: Photo;
  uses: number;
  /** The photo is on the open spread (Design outlines it). */
  onSpread?: boolean;
  /** The photo is in the selected frame. */
  active?: boolean;
  /** Name, stars and label under the photo (Library) instead of marks on it. */
  caption?: boolean;
  onClick(e: MouseEvent, id: string): void;
}): JSX.Element {
  const { photo, uses } = props;
  const selected = useBrowserStore((s) => s.selected.has(photo.id));
  const missing = useFileStore((s) => s.missing.has(photo.id));
  const name = fileName(photo.path);
  const marks = (
    <>
      {photo.color && (
        <span className="thumb-label" data-color={photo.color} title={tp.colors[photo.color]} />
      )}
      {(photo.rating ?? 0) > 0 && (
        <span className="thumb-rating" aria-label={`${photo.rating} ★`}>
          {'★'.repeat(photo.rating ?? 0)}
        </span>
      )}
    </>
  );
  return (
    <div
      className="thumb-cell"
      data-caption={props.caption || undefined}
      role="option"
      aria-selected={selected}
      aria-label={name}
      title={name}
      data-used={uses > 0 || undefined}
      data-on-spread={props.onSpread || undefined}
      data-active={props.active || undefined}
      data-missing={missing || undefined}
      onClick={(e) => props.onClick(e, photo.id)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(PHOTO_DRAG_TYPE, photo.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <span className="thumb-picture">
        <img
          className="thumb"
          src={`sdimg://thumb/${photo.quickHash}`}
          alt=""
          decoding="async"
          draggable={false}
        />
        {import.meta.env.DEV && photo.faces.length > 0 && <FaceBoxes photo={photo} />}
        {photo.hero && (
          <span className="thumb-hero" title={tp.hero} data-testid="hero-flag">
            <HeroFlag />
          </span>
        )}
        {missing && (
          <span className="thumb-missing" title={strings.relink.missingBadge} data-testid="missing-badge">
            !
          </span>
        )}
        {uses > 0 && (
          <span className="thumb-uses" title={tp.usedTimes} data-testid="usage-count">
            {uses}
          </span>
        )}
        {!props.caption && marks}
      </span>
      {props.caption && (
        <span className="thumb-caption">
          {marks}
          <span className="thumb-name">{name}</span>
        </span>
      )}
    </div>
  );
});
