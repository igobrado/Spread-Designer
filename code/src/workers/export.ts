/** Export worker (utilityProcess): renders one spread or writes one PDF at a time; see exportProtocol.ts. */
import type { ExportWorkerRequest, ExportWorkerResponse } from '@shared/exportProtocol';
import { renderSpread, writePdf } from './exportSpread';

const reply = (response: ExportWorkerResponse): void => process.parentPort.postMessage(response);
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

process.parentPort.on('message', (event: Electron.MessageEvent) => {
  const request = event.data as ExportWorkerRequest;
  const work = request.type === 'pdf' ? writePdf(request.plan).then((f) => [f]) : renderSpread(request.plan);
  work.then(
    (files) => reply({ type: 'done', taskId: request.taskId, files }),
    (error: unknown) => reply({ type: 'failed', taskId: request.taskId, message: messageOf(error) }),
  );
});
