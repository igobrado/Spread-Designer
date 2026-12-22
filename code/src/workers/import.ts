/** Import worker (utilityProcess): one request at a time; see importProtocol.ts. */
import type { WorkerRequest, WorkerResponse } from '@shared/importProtocol';
import { facesFor } from './faces';
import { processImage } from './imageProcessing';

const reply = (response: WorkerResponse): void => process.parentPort.postMessage(response);
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

process.parentPort.on('message', (event: Electron.MessageEvent) => {
  const request = event.data as WorkerRequest;
  if (request.type === 'process') {
    processImage(request.path, request.cacheDir).then(
      ({ photo, cached }) => reply({ type: 'done', taskId: request.taskId, photo, cached }),
      (error: unknown) =>
        reply({ type: 'failed', taskId: request.taskId, path: request.path, message: messageOf(error) }),
    );
  } else if (request.type === 'faces') {
    facesFor(request.cacheDir, request.hash, request.modelPath).then(
      (faces) =>
        reply(
          faces === 'unavailable'
            ? { type: 'faces-unavailable', taskId: request.taskId }
            : { type: 'faces', taskId: request.taskId, hash: request.hash, faces },
        ),
      (error: unknown) =>
        reply({ type: 'failed', taskId: request.taskId, path: request.hash, message: messageOf(error) }),
    );
  }
});
