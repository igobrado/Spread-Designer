/**
 * Local log and crash reports (G8): nothing is ever sent anywhere. The log is
 * `<userData>/logs/main.log`; crash dumps go next to it in `logs/crashes`, so "Show Logs" opens
 * everything there is to look at after a problem.
 */
import { join } from 'node:path';
import { app, crashReporter, shell } from 'electron';
import log from 'electron-log/main';

const MAX_LOG_BYTES = 5 * 1024 * 1024;
const MAX_RENDERER_MESSAGE = 4000;

export const logsDir = (): string => join(app.getPath('userData'), 'logs');

/** Call once, before `ready` and after the user-data folder is final. */
export function setupLogging(): void {
  log.transports.file.resolvePathFn = () => join(logsDir(), 'main.log');
  log.transports.file.maxSize = MAX_LOG_BYTES;
  // Everything main already writes to the console also lands in the file.
  Object.assign(console, log.functions);
  log.errorHandler.startCatching({ showDialog: false });

  app.setPath('crashDumps', join(logsDir(), 'crashes'));
  crashReporter.start({ uploadToServer: false });

  app.on('child-process-gone', (_e, d) =>
    log.error(`Process stopped: ${d.name ?? d.type} (${d.reason}, exit code ${d.exitCode})`),
  );
  app.on('render-process-gone', (_e, _contents, d) =>
    log.error(`Window process stopped: ${d.reason} (exit code ${d.exitCode})`),
  );
  log.info(`${app.getName()} ${app.getVersion()} on ${process.platform} ${process.arch}`);
}

/** An error the renderer caught (uncaught error or rejected promise). */
export function logRendererError(message: unknown): void {
  if (typeof message !== 'string') return;
  log.error(`[window] ${message.slice(0, MAX_RENDERER_MESSAGE)}`);
}

export const logWarning = (message: string): void => log.warn(message);

export function showLogs(): void {
  void shell.openPath(logsDir());
}
