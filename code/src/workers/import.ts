/** Import worker (utilityProcess): processes one photo per request; see importProtocol.ts. */
import type { WorkerRequest, WorkerResponse } from '@shared/importProtocol';
import { processImage } from './imageProcessing';

process.parentPort.on('message', (event: Electron.MessageEvent) => {
  const request = event.data as WorkerRequest;
  if (request.type !== 'process') return;
  const reply = (response: WorkerResponse): void => process.parentPort.postMessage(response);
  processImage(request.path, request.cacheDir).then(
    ({ photo, cached }) => reply({ type: 'done', taskId: request.taskId, photo, cached }),
    (error: unknown) =>
      reply({
        type: 'failed',
        taskId: request.taskId,
        path: request.path,
        message: error instanceof Error ? error.message : String(error),
      }),
  );
});
