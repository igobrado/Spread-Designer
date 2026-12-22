import type { JSX } from 'react';
import { cropForCell } from '@shared/layout';
import type { Frame } from '@shared/model';
import { setFrameCrop } from '@shared/spreadEdit';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import { Icon, type IconName } from '../shell/Icon';
import { removeSelectedFrame } from './commands';
import { useEditorStore } from './editorStore';

const t = strings.frameBar;

/**
 * Small toolbar above the selected photo: pan and zoom it, reset its crop, remove it. Drawn in
 * the stage's mm space and scaled by --inv-zoom, so it keeps its screen size at any zoom.
 */
export function FrameBar(props: { frame: Frame; canvas: { w: number; h: number } }): JSX.Element {
  const { frame, canvas } = props;
  const button = (icon: IconName, label: string, run: () => void, testId: string, disabled = false) => (
    <button
      className="icon-button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={run}
      data-testid={testId}
    >
      <Icon name={icon} />
    </button>
  );
  const resetCrop = (): void => {
    const { project, update } = useProjectStore.getState();
    const spread = project?.spreads[useEditorStore.getState().spreadIndex];
    const photo = project?.photos.find((p) => p.id === frame.photoId);
    if (!spread || !photo) return;
    update((p) => setFrameCrop(p, spread.id, frame.id, cropForCell(photo, frame.rect.w / frame.rect.h)));
  };
  return (
    <div
      className="frame-bar"
      role="toolbar"
      aria-label={t.label}
      data-testid="frame-bar"
      style={{ left: frame.rect.x, top: frame.rect.y }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {button('crop', t.crop, () => useEditorStore.getState().setCropFrame(frame.id), 'frame-bar-crop')}
      {button('reset', t.reset, resetCrop, 'frame-bar-reset')}
      <span className="toolbar-separator" />
      {button('trash', t.remove, () => removeSelectedFrame(canvas), 'frame-bar-remove', frame.locked)}
    </div>
  );
}
