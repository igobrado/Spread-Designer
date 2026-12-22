/** Runs imports on a pool of workers (P2) and reports progress as ImportEvents. */
import type { ImportEvent, WorkerRequest, WorkerResponse } from '@shared/importProtocol';
import { expandImportPaths } from './fsWalk';

/** The parts of Electron's UtilityProcess the service uses, so tests can supply fakes. */
export interface WorkerLike {
  postMessage(message: WorkerRequest): void;
  on(event: 'message', listener: (message: WorkerResponse) => void): void;
  on(event: 'exit', listener: (code: number) => void): void;
  kill(): void;
}

interface Task {
  taskId: number;
  jobId: number;
  path: string;
}

interface Job {
  total: number;
  remaining: number;
  imported: number;
  failed: number;
}

interface Slot {
  worker: WorkerLike;
  task: Task | undefined;
}

export class ImportService {
  private nextJobId = 1;
  private nextTaskId = 1;
  private readonly queue: Task[] = [];
  private readonly jobs = new Map<number, Job>();
  private readonly slots: Slot[] = [];

  constructor(
    private readonly spawn: () => WorkerLike,
    private readonly cacheDir: string,
    private readonly workerCount: number,
    private readonly emit: (event: ImportEvent) => void,
  ) {}

  /** Starts an import and resolves with its job id once the file list is known. */
  async start(paths: string[]): Promise<number> {
    const files = await expandImportPaths(paths);
    const jobId = this.nextJobId++;
    this.jobs.set(jobId, { total: files.length, remaining: files.length, imported: 0, failed: 0 });
    this.emit({ type: 'started', jobId, total: files.length });
    if (files.length === 0) {
      this.finish(jobId);
      return jobId;
    }
    for (const path of files) this.queue.push({ taskId: this.nextTaskId++, jobId, path });
    this.pump();
    return jobId;
  }

  dispose(): void {
    for (const slot of this.slots) slot.worker.kill();
    this.slots.length = 0;
  }

  private pump(): void {
    while (this.slots.length < this.workerCount && this.slots.length < this.queue.length + this.busyCount()) {
      this.slots.push(this.createSlot());
    }
    for (const slot of this.slots) {
      if (slot.task) continue;
      const task = this.queue.shift();
      if (!task) break;
      slot.task = task;
      slot.worker.postMessage({
        type: 'process',
        taskId: task.taskId,
        path: task.path,
        cacheDir: this.cacheDir,
      });
    }
  }

  private busyCount(): number {
    return this.slots.filter((s) => s.task).length;
  }

  private createSlot(): Slot {
    const slot: Slot = { worker: this.spawn(), task: undefined };
    slot.worker.on('message', (response) => {
      const task = slot.task;
      if (!task || task.taskId !== response.taskId) return;
      slot.task = undefined;
      if (response.type === 'done') this.emit({ type: 'photo', jobId: task.jobId, photo: response.photo });
      else this.emit({ type: 'failed', jobId: task.jobId, path: task.path, message: response.message });
      this.complete(task.jobId, response.type === 'done');
      this.pump();
    });
    slot.worker.on('exit', () => {
      // A crashed worker (e.g. a corrupt file in a native decoder) fails only its own photo.
      const index = this.slots.indexOf(slot);
      if (index >= 0) this.slots.splice(index, 1);
      const task = slot.task;
      if (task) {
        slot.task = undefined;
        this.emit({
          type: 'failed',
          jobId: task.jobId,
          path: task.path,
          message: 'The import worker stopped',
        });
        this.complete(task.jobId, false);
      }
      this.pump();
    });
    return slot;
  }

  private complete(jobId: number, ok: boolean): void {
    const job = this.jobs.get(jobId);
    if (!job) return;
    job.remaining--;
    if (ok) job.imported++;
    else job.failed++;
    if (job.remaining === 0) this.finish(jobId);
  }

  private finish(jobId: number): void {
    const job = this.jobs.get(jobId);
    if (!job) return;
    this.jobs.delete(jobId);
    this.emit({ type: 'finished', jobId, imported: job.imported, failed: job.failed });
  }
}
