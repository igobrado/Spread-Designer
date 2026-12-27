import { useEffect, useRef, type JSX, type KeyboardEvent } from 'react';
import type { Photo } from '@shared/model';
import { strings } from '@shared/strings';
import { Icon } from '../shell/Icon';
import { useBrowserStore } from './browserStore';
import { spreadsWith } from './removal';

const t = strings.removePhotos;

/** Delete in a photo grid removes the selected photos, not the frame selected on the spread. */
export function onGridDelete(remove: () => void): (e: KeyboardEvent) => void {
  return (e) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat && useBrowserStore.getState().selected.size > 0) remove();
  };
}

/** Shown while photos are selected: removes them from the project. */
export function RemovePhotosButton(props: {
  visible: readonly Photo[];
  onRemove(): void;
}): JSX.Element | null {
  const selected = useBrowserStore((s) => s.selected);
  const count = selected.size && props.visible.filter((p) => selected.has(p.id)).length;
  if (count === 0) return null;
  return (
    <button
      className="button button-quiet"
      title={t.hint}
      onClick={props.onRemove}
      data-testid="remove-photos"
    >
      <Icon name="trash" />
      {t.button(count)}
    </button>
  );
}

/** Asks before photos that are in the album are removed from it. */
export function RemovePhotosDialog(props: {
  ids: ReadonlySet<string>;
  /** How many of them are on spreads. */
  used: number;
  onRemove(): void;
  onClose(): void;
}): JSX.Element {
  const { ids, used, onRemove, onClose } = props;
  const spreads = spreadsWith(ids);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => confirmRef.current?.focus(), []);
  return (
    <div className="dialog-backdrop">
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-photos-title"
        onKeyDown={(e) => {
          // A second press of Delete must not reach the spread behind the dialog.
          e.stopPropagation();
          if (e.key === 'Escape') onClose();
        }}
      >
        <h2 id="remove-photos-title" className="dialog-title">
          {t.title(ids.size)}
        </h2>
        <p className="form-hint">
          {t.used(used, ids.size, t.onSpreads(spreads.join(', '), spreads.length))} {t.files}
        </p>
        <div className="dialog-actions">
          <button className="button button-quiet" onClick={onClose}>
            {t.cancel}
          </button>
          <button ref={confirmRef} className="button button-primary" onClick={onRemove}>
            {t.apply}
          </button>
        </div>
      </div>
    </div>
  );
}
