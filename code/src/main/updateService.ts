/**
 * Checks for a new version and gets it ready (G7). The check at start is silent unless it finds
 * something; one the user asked for also reports that it is running, found nothing or failed.
 */
import type { InstallResult, UpdateStatus } from '@shared/updates';

/** The parts of electron-updater's AppUpdater the service uses, so tests can supply a fake. */
export interface UpdaterLike {
  autoDownload: boolean;
  checkForUpdates(): Promise<{ isUpdateAvailable: boolean; updateInfo: { version: string } } | null>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
  on(event: 'download-progress', listener: (progress: { percent: number }) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
}

export interface UpdateServiceOptions {
  /** Undefined when the app runs from source. */
  updater: UpdaterLike | undefined;
  version: string;
  /** False where the app cannot replace itself (macOS without an Apple signature). */
  canInstall: boolean;
  emit: (status: UpdateStatus) => void;
  /** Work that a restart would cut off, e.g. an export. */
  isBusy: () => boolean;
  /** Writes pending project changes; false if that failed. */
  save: () => Promise<boolean>;
}

export class UpdateService {
  /** The check, and the download after it, that is running now. */
  private running: Promise<void> | undefined;
  /** The user asked, so every step is reported. */
  private asked = false;
  /** Last status, reported or not. */
  private status: UpdateStatus | undefined;
  private installing = false;

  constructor(private readonly options: UpdateServiceOptions) {
    const { updater } = options;
    if (!updater) return;
    updater.autoDownload = false; // started here, and only where it can be installed
    updater.on('download-progress', ({ percent }) => {
      if (this.status?.state === 'downloading')
        this.set({ ...this.status, percent: Math.round(percent) }, this.asked);
    });
    // Failed checks and downloads also reject; the installer not starting is only an event.
    updater.on('error', () => {
      if (!this.installing) return;
      this.installing = false;
      this.set({ state: 'failed', step: 'install' }, true);
    });
  }

  /** Version the user can download, when the app cannot install it itself. */
  get available(): string | undefined {
    return this.status?.state === 'available' ? this.status.version : undefined;
  }

  async check(asked: boolean): Promise<void> {
    const { updater, emit } = this.options;
    if (!updater) {
      if (asked) emit({ state: 'not-installed' });
      return;
    }
    if (asked) this.asked = true;
    if (this.running || this.status?.state === 'ready') {
      // Already on it (or done): show how far it is instead of starting again.
      if (asked && this.status) emit(this.status);
      return this.running;
    }
    this.running = this.run(updater).finally(() => {
      this.running = undefined;
      this.asked = false;
    });
    return this.running;
  }

  async install(): Promise<InstallResult> {
    const { updater, isBusy, save } = this.options;
    if (!updater || this.status?.state !== 'ready' || this.installing || isBusy()) return 'busy';
    this.installing = true;
    // Saved before the installer starts: it stops the app about a second later, ready or not.
    const saved = await save();
    if (!saved || isBusy()) {
      this.installing = false;
      return saved ? 'busy' : 'save-failed';
    }
    updater.quitAndInstall(true, true);
    return 'restarting';
  }

  private set(status: UpdateStatus, report: boolean): void {
    this.status = status;
    if (report) this.options.emit(status);
  }

  private async run(updater: UpdaterLike): Promise<void> {
    let step: 'check' | 'download' = 'check';
    try {
      this.set({ state: 'checking' }, this.asked);
      const result = await updater.checkForUpdates();
      if (!result?.isUpdateAvailable) {
        this.set({ state: 'current', version: this.options.version }, this.asked);
        return;
      }
      const { version } = result.updateInfo;
      if (!this.options.canInstall) {
        this.set({ state: 'available', version }, true);
        return;
      }
      step = 'download';
      this.set({ state: 'downloading', version, percent: 0 }, this.asked);
      await updater.downloadUpdate();
      this.set({ state: 'ready', version }, true);
    } catch {
      // electron-updater has already logged the reason; being offline is normal (G5).
      this.set({ state: 'failed', step }, this.asked);
    }
  }
}
