import { EventEmitter } from 'node:events';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ImportEvent, WorkerRequest, WorkerResponse } from '@shared/importProtocol';
import { ImportService, type WorkerLike } from '../src/main/importService';
import { processImage } from '../src/workers/imageProcessing';
import { makeCorrupt, makePhotoFolder } from './fixtures/images';
import { tempDir } from './helpers';

/** Runs processImage in-process, like the real utilityProcess worker does. */
class FakeWorker extends EventEmitter implements WorkerLike {
  static spawned = 0;
  constructor(private readonly crashOn?: string) {
    super();
    FakeWorker.spawned++;
  }
  postMessage(request: WorkerRequest): void {
    if (this.crashOn && request.path.endsWith(this.crashOn)) {
      setTimeout(() => this.emit('exit', 1), 5);
      return;
    }
    processImage(request.path, request.cacheDir).then(
      ({ photo, cached }) =>
        this.emit('message', {
          type: 'done',
          taskId: request.taskId,
          photo,
          cached,
        } satisfies WorkerResponse),
      (e: Error) =>
        this.emit('message', {
          type: 'failed',
          taskId: request.taskId,
          path: request.path,
          message: e.message,
        } satisfies WorkerResponse),
    );
  }
  kill(): void {
    this.emit('exit', 0);
  }
}

function run(service: ImportService, paths: string[], events: ImportEvent[]): Promise<number> {
  return new Promise((resolve) => {
    void service.start(paths).then((jobId) => {
      const check = setInterval(() => {
        if (events.some((e) => e.type === 'finished' && e.jobId === jobId)) {
          clearInterval(check);
          resolve(jobId);
        }
      }, 5);
    });
  });
}

describe('ImportService', () => {
  it('imports a folder on several workers and reports every photo once', async () => {
    const dir = tempDir();
    await makePhotoFolder(join(dir, 'photos'), 24);
    const events: ImportEvent[] = [];
    FakeWorker.spawned = 0;
    const service = new ImportService(
      () => new FakeWorker(),
      join(dir, 'cache'),
      3,
      (e) => events.push(e),
    );

    await run(service, [join(dir, 'photos')], events);

    expect(events[0]).toMatchObject({ type: 'started', total: 24 });
    const photos = events.filter((e) => e.type === 'photo');
    expect(new Set(photos.map((e) => (e.type === 'photo' ? e.photo.path : ''))).size).toBe(24);
    expect(events.at(-1)).toMatchObject({ type: 'finished', imported: 24, failed: 0 });
    expect(FakeWorker.spawned).toBe(3);
  });

  it('reports a corrupt file and keeps going', async () => {
    const dir = tempDir();
    await makePhotoFolder(join(dir, 'photos'), 5);
    makeCorrupt(join(dir, 'photos', '0002b.jpg'));
    const events: ImportEvent[] = [];
    const service = new ImportService(
      () => new FakeWorker(),
      join(dir, 'cache'),
      2,
      (e) => events.push(e),
    );

    await run(service, [join(dir, 'photos')], events);

    expect(events.filter((e) => e.type === 'failed').map((e) => (e.type === 'failed' ? e.path : ''))).toEqual(
      [join(dir, 'photos', '0002b.jpg')],
    );
    expect(events.at(-1)).toMatchObject({ type: 'finished', imported: 5, failed: 1 });
  });

  it('fails only the current photo when a worker crashes, and replaces the worker', async () => {
    const dir = tempDir();
    await makePhotoFolder(join(dir, 'photos'), 6);
    const events: ImportEvent[] = [];
    let first = true;
    const spawn = (): WorkerLike => {
      const crashOn = first ? '0003.jpg' : undefined;
      first = false;
      return new FakeWorker(crashOn);
    };
    const service = new ImportService(spawn, join(dir, 'cache'), 1, (e) => events.push(e));

    await run(service, [join(dir, 'photos')], events);

    expect(events.at(-1)).toMatchObject({ type: 'finished', imported: 5, failed: 1 });
    expect(events.find((e) => e.type === 'failed')).toMatchObject({ message: 'The import worker stopped' });
  });

  it('finishes immediately when nothing is importable', async () => {
    const events: ImportEvent[] = [];
    const service = new ImportService(
      () => new FakeWorker(),
      tempDir(),
      2,
      (e) => events.push(e),
    );
    await run(service, [tempDir()], events);
    expect(events).toEqual([
      { type: 'started', jobId: 1, total: 0 },
      { type: 'finished', jobId: 1, imported: 0, failed: 0 },
    ]);
  });

  it('processes single files without import events', async () => {
    const dir = tempDir();
    const [good] = await makePhotoFolder(join(dir, 'p'), 1);
    const bad = makeCorrupt(join(dir, 'bad.jpg'));
    const events: ImportEvent[] = [];
    const service = new ImportService(
      () => new FakeWorker(),
      join(dir, 'cache'),
      2,
      (e) => events.push(e),
    );
    const results = await service.process([good!, bad]);
    expect(results.map((r) => [r.path, r.ok])).toEqual([
      [good, true],
      [bad, false],
    ]);
    expect(events).toEqual([]);
    service.dispose();
  });
});
