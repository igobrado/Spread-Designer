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
  PdfPlan,
  SpreadPlan,
} from '@shared/exportProtocol';
import { strings } from '@shared/strings';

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
  /** Deletes a PDF export's temporary folder. */
  removeDir: (dir: string) => Promise<void>;
}

/** A PDF export: the spreads go to `tempDir`, then into one PDF. */
export interface PdfJob {
  tempDir: string;
  plan(images: string[]): PdfPlan;
}

type Request = ExportWorkerRequest extends infer R ? (R extends unknown ? Omit<R, 'taskId'> : never) : never;

interface Task {
  taskId: number;
  jobId: number;
  request: Request;
  settle(response: ExportWorkerResponse): void;
}

interface Slot {
  worker: ExportWorkerLike;
  task: Task | undefined;
}

interface Job {
  remaining: number;
  done: number;
  failed: number;
  /** JPEG of each spread by number, for the PDF. */
  images: Map<number, string>;
  pdf: PdfJob | undefined;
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
  start(plans: SpreadPlan[], folder: string, pdf?: PdfJob): number {
    const jobId = this.nextJobId++;
    const job: Job = { remaining: plans.length, done: 0, failed: 0, images: new Map(), pdf };
    this.jobs.set(jobId, job);
    const slides = plans[0]?.slides;
    this.options.emit({
      type: 'started',
      jobId,
      total: plans.length,
      folder,
      ...(slides ? { slides } : {}),
    });
    if (plans.length === 0) void this.spreadsSettled(jobId);
    for (const plan of plans) {
      this.queue.push({
        taskId: this.nextTaskId++,
        jobId,
        request: { type: 'export', plan },
        settle: (response) => this.settleSpread(jobId, plan, response),
      });
    }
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
      slot.worker.postMessage({ ...task.request, taskId: task.taskId } as ExportWorkerRequest);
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
      task.settle(response);
      this.pump();
    });
    slot.worker.on('exit', () => {
      const index = this.slots.indexOf(slot);
      if (index < 0) return;
      this.slots.splice(index, 1);
      const task = slot.task;
      slot.task = undefined;
      if (task) task.settle({ type: 'failed', taskId: task.taskId, message: WORKER_STOPPED });
      this.pump();
    });
    return slot;
  }

  private settleSpread(jobId: number, plan: SpreadPlan, response: ExportWorkerResponse): void {
    const job = this.jobs.get(jobId);
    if (!job) return;
    const { spreadId, number } = plan;
    if (response.type === 'done') {
      job.done++;
      if (response.files[0]) job.images.set(number, response.files[0]);
      this.options.emit({ type: 'spread-done', jobId, spreadId, number, files: response.files });
    } else {
      job.failed++;
      this.options.emit({ type: 'spread-failed', jobId, spreadId, number, message: response.message });
    }
    job.remaining--;
    if (job.remaining === 0) void this.spreadsSettled(jobId);
  }

  /** All spreads are done: a PDF export now writes the PDF, if every spread made it. */
  private async spreadsSettled(jobId: number): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;
    const pdf = job.pdf;
    if (!pdf) return this.finish(jobId);
    if (job.failed > 0) {
      this.options.emit({ type: 'failed', jobId, message: strings.export.pdfIncomplete });
      await this.options.removeDir(pdf.tempDir).catch(() => undefined);
      return this.finish(jobId);
    }
    const images = [...job.images.entries()].sort((a, b) => a[0] - b[0]).map(([, path]) => path);
    this.queue.push({
      taskId: this.nextTaskId++,
      jobId,
      request: { type: 'pdf', plan: pdf.plan(images) },
      settle: (response) => {
        if (response.type === 'failed')
          this.options.emit({ type: 'failed', jobId, message: response.message });
        void this.options
          .removeDir(pdf.tempDir)
          .catch(() => undefined)
          .finally(() => this.finish(jobId));
      },
    });
    this.pump();
  }

  private finish(jobId: number): void {
    const job = this.jobs.get(jobId);
    if (!job) return;
    this.jobs.delete(jobId);
    this.options.emit({ type: 'finished', jobId, done: job.done, failed: job.failed });
  }
}
