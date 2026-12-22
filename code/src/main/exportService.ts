/**
 * Runs exports in the background (X4): spreads are rendered side by side on a few utility
 * processes, and each one reports success or its own error, so one bad spread never stops the
 * rest. The workers are started for an export and stopped when nothing is left to do, so their
 * memory is not kept while the user edits.
 */
import type {
  ExportEvent,
  ExportWorkerRequest,
  ExportWorkerResponse,
  SpreadPlan,
} from '@shared/exportProtocol';

/** The parts of Electron's UtilityProcess the service uses, so tests can supply fakes. */
export interface ExportWorkerLike {
  postMessage(message: ExportWorkerRequest): void;
  on(event: 'message', listener: (message: ExportWorkerResponse) => void): void;
  on(event: 'exit', listener: (code: number) => void): void;
  kill(): void;
}

export interface ExportServiceOptions {
  spawn: () => ExportWorkerLike;
  workerCount: number;
  emit: (event: ExportEvent) => void;
}

interface Task {
  taskId: number;
  jobId: number;
  plan: SpreadPlan;
}

interface Slot {
  worker: ExportWorkerLike;
  task: Task | undefined;
}

interface Job {
  remaining: number;
  done: number;
  failed: number;
}

const WORKER_STOPPED = 'The export worker stopped';

export class ExportService {
  private nextJobId = 1;
  private nextTaskId = 1;
  private readonly queue: Task[] = [];
  private readonly slots: Slot[] = [];
  private readonly jobs = new Map<number, Job>();

  constructor(private readonly options: ExportServiceOptions) {}

  /** Queues the spreads and returns the job id; progress arrives as events. */
  start(plans: SpreadPlan[], folder: string): number {
    const jobId = this.nextJobId++;
    this.jobs.set(jobId, { remaining: plans.length, done: 0, failed: 0 });
    this.options.emit({ type: 'started', jobId, total: plans.length, folder });
    if (plans.length === 0) this.finish(jobId);
    for (const plan of plans) this.queue.push({ taskId: this.nextTaskId++, jobId, plan });
    this.pump();
    return jobId;
  }

  get busy(): boolean {
    return this.jobs.size > 0;
  }

  dispose(): void {
    for (const slot of this.slots) slot.worker.kill();
    this.slots.length = 0;
  }

  private pump(): void {
    while (this.queue.length > 0) {
      let slot = this.slots.find((s) => !s.task);
      if (!slot && this.slots.length < this.options.workerCount) slot = this.spawn();
      if (!slot) return;
      const task = this.queue.shift() as Task;
      slot.task = task;
      slot.worker.postMessage({ type: 'export', taskId: task.taskId, plan: task.plan });
    }
    // Nothing left to start: workers without a task are stopped to give their memory back.
    if (this.slots.every((s) => !s.task)) this.dispose();
  }

  private spawn(): Slot {
    const slot: Slot = { worker: this.options.spawn(), task: undefined };
    this.slots.push(slot);
    slot.worker.on('message', (response) => {
      const task = slot.task;
      if (!task || response.taskId !== task.taskId) return;
      slot.task = undefined;
      this.settle(task, response);
      this.pump();
    });
    slot.worker.on('exit', () => {
      const index = this.slots.indexOf(slot);
      if (index < 0) return;
      this.slots.splice(index, 1);
      const task = slot.task;
      slot.task = undefined;
      if (task) this.settle(task, { type: 'failed', taskId: task.taskId, message: WORKER_STOPPED });
      this.pump();
    });
    return slot;
  }

  private settle(task: Task, response: ExportWorkerResponse): void {
    const job = this.jobs.get(task.jobId);
    if (!job) return;
    const { spreadId, number } = task.plan;
    if (response.type === 'done') {
      job.done++;
      this.options.emit({ type: 'spread-done', jobId: task.jobId, spreadId, number, files: response.files });
    } else {
      job.failed++;
      this.options.emit({
        type: 'spread-failed',
        jobId: task.jobId,
        spreadId,
        number,
        message: response.message,
      });
    }
    job.remaining--;
    if (job.remaining === 0) this.finish(task.jobId);
  }

  private finish(jobId: number): void {
    const job = this.jobs.get(jobId);
    if (!job) return;
    this.jobs.delete(jobId);
    this.options.emit({ type: 'finished', jobId, done: job.done, failed: job.failed });
  }
}
