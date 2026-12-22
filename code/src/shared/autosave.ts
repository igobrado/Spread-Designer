/**
 * Debounced autosave (P8): a save starts AUTOSAVE_DELAY_MS after the last change. Saves never
 * overlap; changes made during a save trigger another one when it finishes.
 */
export const AUTOSAVE_DELAY_MS = 2000;

export interface AutosaveTimers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realTimers: AutosaveTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export class Autosaver {
  private timer: unknown;
  private pending = false;
  private running: Promise<void> | undefined;

  constructor(
    private readonly save: () => Promise<void>,
    private readonly delayMs = AUTOSAVE_DELAY_MS,
    private readonly timers: AutosaveTimers = realTimers,
  ) {}

  /** Call after every change. */
  changed(): void {
    this.pending = true;
    if (this.timer !== undefined) this.timers.clear(this.timer);
    this.timer = this.timers.set(() => {
      this.timer = undefined;
      void this.flush();
    }, this.delayMs);
  }

  get hasPendingChanges(): boolean {
    return this.pending;
  }

  /** Saves now if anything changed (Cmd/Ctrl+S, window close). */
  async flush(): Promise<void> {
    if (this.timer !== undefined) {
      this.timers.clear(this.timer);
      this.timer = undefined;
    }
    while (this.running) await this.running;
    if (!this.pending) return;
    this.pending = false;
    this.running = this.save()
      .catch((error: unknown) => {
        this.pending = true;
        throw error;
      })
      .finally(() => {
        this.running = undefined;
      });
    await this.running;
  }

  dispose(): void {
    if (this.timer !== undefined) this.timers.clear(this.timer);
  }
}
