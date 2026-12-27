import type { JSX } from 'react';
import { slidesOf } from '@shared/carousel';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { Icon, type IconName } from '../shell/Icon';
import { addTextToSpread, toggleSpreadMode } from './commands';
import { useEditorStore } from './editorStore';

const tt = strings.toolbar;
const te = strings.editor;

function Tool(props: {
  icon: IconName;
  label: string;
  title?: string;
  pressed?: boolean;
  testId: string;
  onClick(): void;
}): JSX.Element {
  return (
    <button
      className="tool"
      title={props.title}
      aria-pressed={props.pressed}
      onClick={props.onClick}
      data-testid={props.testId}
    >
      <Icon name={props.icon} />
      {props.label}
    </button>
  );
}

/** Left of the spread: layout mode, text, guides and Auto Design (E5, E6, T1). */
export function ToolRail(props: {
  project: Project;
  canvas: { w: number; h: number };
  onAutoDesign: (() => void) | undefined;
}): JSX.Element {
  const { project, canvas } = props;
  const index = useEditorStore((s) => s.spreadIndex);
  const guides = useEditorStore((s) => s.guides);
  const spread = project.spreads[Math.min(index, project.spreads.length - 1)];
  const setMode = (mode: 'grid' | 'free'): void => {
    if (spread && spread.mode !== mode) void toggleSpreadMode(canvas);
  };
  return (
    <div className="tool-rail" role="toolbar" aria-label={tt.label} aria-orientation="vertical">
      {spread && !slidesOf(project) && (
        <>
          <Tool
            icon="layouts"
            label={te.grid}
            pressed={spread.mode === 'grid'}
            onClick={() => setMode('grid')}
            testId="mode-grid"
          />
          <Tool
            icon="free"
            label={te.free}
            pressed={spread.mode === 'free'}
            onClick={() => setMode('free')}
            testId="mode-free"
          />
        </>
      )}
      {spread && (
        <Tool
          icon="text"
          label={tt.text}
          title={strings.actions['text.add']}
          onClick={() => addTextToSpread(canvas)}
          testId="add-text"
        />
      )}
      <Tool
        icon="guides"
        label={tt.guides}
        pressed={guides}
        onClick={() => useEditorStore.getState().toggleGuides()}
        testId="toggle-guides"
      />
      {props.onAutoDesign && (
        <Tool
          icon="sparkle"
          label={tt.auto}
          title={strings.actions['album.autoDesign']}
          onClick={props.onAutoDesign}
          testId="auto-design"
        />
      )}
    </div>
  );
}
