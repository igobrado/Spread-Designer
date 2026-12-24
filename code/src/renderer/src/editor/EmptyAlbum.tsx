import type { JSX } from 'react';
import { strings } from '@shared/strings';
import { Icon } from '../shell/Icon';
import { addSpreadAfterCurrent, addSpreadWithPhoto } from './commands';
import { usePhotoDrop } from './usePhotoDrop';

/** In place of the canvas while the album has no spreads: drop a photo, add a spread or auto design. */
export function EmptyAlbum(props: { canvas: { w: number; h: number }; onAutoDesign(): void }): JSX.Element {
  const { canvas } = props;
  const drop = usePhotoDrop((photoId) => void addSpreadWithPhoto(photoId, canvas));
  return (
    <div className="welcome empty-album" data-testid="empty-album" {...drop}>
      <p className="empty">{strings.editor.startAlbum}</p>
      <div className="welcome-actions">
        <button
          className="button"
          onClick={() => addSpreadAfterCurrent(canvas)}
          data-testid="empty-add-spread"
        >
          <Icon name="plus" />
          {strings.actions['album.addSpread']}
        </button>
        <button className="button button-primary" onClick={props.onAutoDesign}>
          <Icon name="sparkle" />
          {strings.shell.autoDesign}
        </button>
      </div>
    </div>
  );
}
