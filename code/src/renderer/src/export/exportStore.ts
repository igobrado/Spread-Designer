import { create } from 'zustand';
import type { ExportEvent } from '@shared/exportProtocol';

export interface ExportStatus {
  jobId: number;
  total: number;
  done: number;
  failures: { number: number; message: string }[];
  /** The export as a whole failed, e.g. its PDF was not written. */
  jobError?: string;
  finished: boolean;
  /** Set for a carousel: how many slides it has. */
  slides?: number;
}

interface ExportState {
  status: ExportStatus | undefined;
  /** Error that stopped the export before it started (e.g. no lab profile). */
  error: string | undefined;
  apply(event: ExportEvent): void;
  fail(message: string): void;
  dismiss(): void;
}

/** Progress of the background export (X4), fed by main's events. */
export const useExportStore = create<ExportState>((set) => ({
  status: undefined,
  error: undefined,
  apply: (event) =>
    set((state) => {
      if (event.type === 'started') {
        return {
          error: undefined,
          status: {
            jobId: event.jobId,
            total: event.total,
            done: 0,
            failures: [],
            finished: false,
            ...(event.slides ? { slides: event.slides } : {}),
          },
        };
      }
      const status = state.status;
      if (!status || status.jobId !== event.jobId) return state;
      switch (event.type) {
        case 'spread-done':
          return { status: { ...status, done: status.done + 1 } };
        case 'spread-failed':
          return {
            status: {
              ...status,
              failures: [...status.failures, { number: event.number, message: event.message }].sort(
                (a, b) => a.number - b.number,
              ),
            },
          };
        case 'failed':
          return { status: { ...status, jobError: event.message } };
        case 'finished':
          return { status: { ...status, finished: true } };
      }
    }),
  fail: (message) => set({ error: message }),
  dismiss: () => set({ status: undefined, error: undefined }),
}));

let subscribed = false;

/** Listens to main's export events once for the app's lifetime. */
export function listenToExports(): void {
  if (subscribed) return;
  subscribed = true;
  window.api.export.onEvent((event) => useExportStore.getState().apply(event));
}
