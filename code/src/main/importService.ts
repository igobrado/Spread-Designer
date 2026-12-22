/**
 * Runs imports on a pool of workers (P2) and reports progress as ImportEvents. Face detection
 * (A5) runs on the same workers with lower priority: a face task starts only when no photo is
 * waiting for or being made into a thumbnail, so faces never delay an import.
 */
import type {
  FacesEvent,
  ImportEvent,
  ImportedPhoto,
  WorkerRequest,
  WorkerResponse,
} from '@shared/importProtocol';
import { expandImportPaths } from './fsWalk';

/** The parts of Electron's UtilityProcess the service uses, so tests can supply fakes. */
export interface WorkerLike {
  postMessage(message: WorkerRequest): void;
  on(event: 'message', listener: (message: WorkerResponse) => void): void;
  on(event: 'exit', listener: (code: number) => void): void;
  kill(): void;
}

type TaskResult = { ok: true; photo: ImportedPhoto } | { ok: false; message: string };

export type ProcessResult = { path: string } & TaskResult;

interface Task {
  taskId: number;
  kind: 'photo' | 'faces';
  request: WorkerRequest;
  /** Called once with the worker's answer, or with undefined when the worker died. */
  settle(response: WorkerResponse | undefined): void;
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

export interface ImportServiceOptions {
  spawn: () => WorkerLike;
  cacheDir: string;
  workerCount: number;
  emit: (event: ImportEvent) => void;
  /** Face model file; without it faces are not detected. */
  faceModelPath?: string;
  emitFaces?: (event: FacesEvent) => void;
}

const WORKER_STOPPED = 'The import worker stopped';

export class ImportService {
  private nextJobId = 1;
  private nextTaskId = 1;
  private readonly photoQueue: Task[] = [];
  private readonly faceQueue: Task[] = [];
  /** Hashes queued or running for face detection, so repeated requests are free. */
  private readonly facesPending = new Set<string>();
  private facesUnavailable = false;
  private readonly jobs = new Map<number, Job>();
  private readonly slots: Slot[] = [];

  constructor(private readonly options: ImportServiceOptions) {
    if (!options.faceModelPath || !options.emitFaces) this.facesUnavailable = true;
  }

  /** Starts an import and resolves with its job id once the file list is known. */
  async start(paths: string[]): Promise<number> {
    const files = await expandImportPaths(paths);
    const jobId = this.nextJobId++;
    const { emit } = this.options;
    this.jobs.set(jobId, { total: files.length, remaining: files.length, imported: 0, failed: 0 });
    emit({ type: 'started', jobId, total: files.length });
    if (files.length === 0) {
      this.finish(jobId);
      return jobId;
    }
    for (const path of files) {
      this.enqueuePhoto(path, (result) => {
        if (result.ok) {
          emit({ type: 'photo', jobId, photo: result.photo });
          this.detectFaces([result.photo.quickHash]);
        } else {
          emit({ type: 'failed', jobId, path, message: result.message });
        }
        this.complete(jobId, result.ok);
      });
    }
    this.pump();
    return jobId;
  }

  /** Processes files on the same workers without import events, e.g. edited versions (P7). */
  process(paths: string[]): Promise<ProcessResult[]> {
    const results = paths.map(
      (path) =>
        new Promise<ProcessResult>((resolve) => {
          this.enqueuePhoto(path, (result) => {
            if (result.ok) this.detectFaces([result.photo.quickHash]);
            resolve({ path, ...result });
          });
        }),
    );
    this.pump();
    return Promise.all(results);
  }

  /**
   * Queues face detection for cached photos. Results arrive through `emitFaces`; photos whose
   * faces are already cached answer quickly without running the model.
   */
  detectFaces(hashes: readonly string[]): void {
    const { cacheDir, faceModelPath, emitFaces } = this.options;
    if (this.facesUnavailable || !faceModelPath || !emitFaces) return;
    for (const hash of hashes) {
      if (this.facesPending.has(hash)) continue;
      this.facesPending.add(hash);
      this.faceQueue.push({
        taskId: this.nextTaskId++,
        kind: 'faces',
        request: { type: 'faces', taskId: 0, hash, cacheDir, modelPath: faceModelPath },
        settle: (response) => {
          this.facesPending.delete(hash);
          if (response?.type === 'faces') emitFaces({ hash, faces: response.faces });
          else if (response?.type === 'faces-unavailable') this.disableFaces();
        },
      });
    }
    this.pump();
  }

  dispose(): void {
    for (const slot of this.slots) slot.worker.kill();
    this.slots.length = 0;
  }

  private disableFaces(): void {
    if (this.facesUnavailable) return;
    this.facesUnavailable = true;
    console.warn('Face detection is unavailable; photos keep empty faces.');
    for (const task of this.faceQueue) this.facesPending.delete(hashOf(task));
    this.faceQueue.length = 0;
  }

  private enqueuePhoto(path: string, done: (result: TaskResult) => void): void {
    this.photoQueue.push({
      taskId: this.nextTaskId++,
      kind: 'photo',
      request: { type: 'process', taskId: 0, path, cacheDir: this.options.cacheDir },
      settle: (response) => {
        if (response?.type === 'done') done({ ok: true, photo: response.photo });
        else if (response?.type === 'failed') done({ ok: false, message: response.message });
        else done({ ok: false, message: WORKER_STOPPED });
      },
    });
  }

  /** The next task to run: photos first; faces only once no photo is waiting or running. */
  private nextTask(): Task | undefined {
    const photo = this.photoQueue.shift();
    if (photo) return photo;
    if (this.slots.some((s) => s.task?.kind === 'photo')) return undefined;
    return this.faceQueue.shift();
  }

  private pump(): void {
    const waiting = this.photoQueue.length + this.faceQueue.length;
    while (this.slots.length < this.options.workerCount && this.slots.length < waiting + this.busyCount()) {
      this.slots.push(this.createSlot());
    }
    for (const slot of this.slots) {
      if (slot.task) continue;
      const task = this.nextTask();
      if (!task) break;
      slot.task = task;
      slot.worker.postMessage({ ...task.request, taskId: task.taskId });
    }
  }

  private busyCount(): number {
    return this.slots.filter((s) => s.task).length;
  }

  private createSlot(): Slot {
    const slot: Slot = { worker: this.options.spawn(), task: undefined };
    slot.worker.on('message', (response) => {
      const task = slot.task;
      if (!task || task.taskId !== response.taskId) return;
      slot.task = undefined;
      task.settle(response);
      this.pump();
    });
    slot.worker.on('exit', () => {
      // A crashed worker (e.g. a corrupt file in a native decoder) fails only its own task.
      const index = this.slots.indexOf(slot);
      if (index >= 0) this.slots.splice(index, 1);
      const task = slot.task;
      slot.task = undefined;
      task?.settle(undefined);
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
    this.options.emit({ type: 'finished', jobId, imported: job.imported, failed: job.failed });
  }
}

function hashOf(task: Task): string {
  return task.request.type === 'faces' ? task.request.hash : '';
}
