import type { ExportSettings } from '@shared/exportProtocol';
import { outputSize, type ExportSize } from '@shared/exportPlan';
import type { Project, Spread } from '@shared/model';
import { textLayerSvg } from '@shared/text';
import { useExportStore } from './exportStore';

/**
 * The spread's text as a transparent PNG at export size, drawn by the browser from the same
 * styles as the editor (WYSIWYG, X1). Undefined when the spread has no text.
 */
export async function renderTextLayer(spread: Spread, size: ExportSize): Promise<Uint8Array | undefined> {
  const svg = textLayerSvg(spread, size);
  if (!svg) return undefined;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');
  context.drawImage(image, 0, 0, size.width, size.height);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Asks for a folder, draws the text layers and hands the spreads to main's export workers. Returns
 * false if the user cancelled. Progress and errors arrive in the export store.
 */
export async function runExport(
  project: Project,
  labSize: ExportSize,
  settings: ExportSettings,
): Promise<boolean> {
  const folder = await window.api.export.chooseFolder();
  if (!folder) return false;
  const size = outputSize(labSize, settings);
  try {
    const text: Record<string, Uint8Array> = {};
    for (const spread of project.spreads) {
      const layer = await renderTextLayer(spread, size);
      if (layer) text[spread.id] = layer;
    }
    await window.api.export.start({ project, settings, text });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // ipcRenderer.invoke wraps main's errors; the user only needs main's own message.
    useExportStore.getState().fail(message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
  }
  return true;
}
