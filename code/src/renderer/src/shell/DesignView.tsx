import type { JSX, ReactNode } from 'react';
import { slidesOf } from '@shared/carousel';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { AlbumWarnings } from '../album/SpreadsSummary';
import { useEditorStore } from '../editor/editorStore';
import { EmptyAlbum } from '../editor/EmptyAlbum';
import { LayoutPanel } from '../editor/LayoutPanel';
import { SpreadCanvas } from '../editor/SpreadCanvas';
import { SpreadHead } from '../editor/SpreadHead';
import { SpreadProperties } from '../editor/SpreadProperties';
import { SpreadStrip } from '../editor/SpreadStrip';
import { ToolRail } from '../editor/ToolRail';
import { useLayoutChoices } from '../editor/useLayoutChoices';
import { PhotoBrowser } from '../photos/PhotoBrowser';
import { SidePanel } from './SidePanel';

/** Design: tools, the open spread and the inspector, with the spreads and the photos below them. */
export function DesignView(props: {
  project: Project;
  /** Undefined when the project's lab profile is not installed. */
  canvas: { w: number; h: number } | undefined;
  /** The open spread. */
  index: number;
  slideRange: { min: number; max: number } | undefined;
  photosShown: boolean;
  inspectorShown: boolean;
  spreadsShown: boolean;
  onAutoDesign(): void;
  onRemovePhotos(): void;
  /** Notices drawn over the spread. */
  overlays: ReactNode;
}): JSX.Element {
  const { project, canvas } = props;
  const carousel = slidesOf(project) !== undefined;
  const hasSpreads = project.spreads.length > 0;
  const choices = useLayoutChoices(project, canvas);
  const layouts = carousel ? undefined : choices;
  const layoutsShown = useEditorStore((s) => s.layoutsShown) && layouts !== undefined;

  return (
    <main className="workspace workspace-design" aria-label={strings.panels.spread}>
      <div className="design-top">
        {canvas && (
          <ToolRail
            project={project}
            canvas={canvas}
            onAutoDesign={carousel ? undefined : props.onAutoDesign}
          />
        )}
        <div className="design-centre">
          {canvas && hasSpreads && (
            <SpreadHead project={project} canvas={canvas} layouts={layouts} slideRange={props.slideRange} />
          )}
          <div className="canvas-area">
            {canvas && hasSpreads && <SpreadCanvas project={project} canvas={canvas} index={props.index} />}
            {canvas && !hasSpreads && <EmptyAlbum canvas={canvas} onAutoDesign={props.onAutoDesign} />}
            {props.overlays}
          </div>
        </div>
        {canvas && layouts && layoutsShown ? (
          <SidePanel side="right" label={strings.layouts.title} testId="panel-layouts">
            <LayoutPanel project={project} canvas={canvas} layouts={layouts} />
          </SidePanel>
        ) : (
          props.inspectorShown && (
            <SidePanel side="right" label={strings.panels.properties} testId="panel-inspector">
              {canvas && <SpreadProperties project={project} canvas={canvas} />}
            </SidePanel>
          )
        )}
      </div>
      {props.spreadsShown && canvas && !carousel && hasSpreads && (
        <>
          <AlbumWarnings />
          <SpreadStrip project={project} canvas={canvas} />
        </>
      )}
      {props.photosShown && <PhotoBrowser onRemove={props.onRemovePhotos} />}
    </main>
  );
}
