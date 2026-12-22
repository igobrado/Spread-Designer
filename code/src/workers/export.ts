/** Export worker (utilityProcess): renders one spread at a time; see exportProtocol.ts. */
import type { ExportWorkerRequest, ExportWorkerResponse } from '@shared/exportProtocol';
import { renderSpread } from './exportSpread';

const reply = (response: ExportWorkerResponse): void => process.parentPort.postMessage(response);
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

process.parentPort.on('message', (event: Electron.MessageEvent) => {
  const request = event.data as ExportWorkerRequest;
  if (request.type !== 'export') return;
  renderSpread(request.plan).then(
    (files) => reply({ type: 'done', taskId: request.taskId, files }),
    (error: unknown) => reply({ type: 'failed', taskId: request.taskId, message: messageOf(error) }),
  );
});
