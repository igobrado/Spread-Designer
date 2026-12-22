import { create } from 'zustand';

export interface ImportFailure {
  path: string;
  message: string;
}

interface ImportState {
  active: boolean;
  done: number;
  total: number;
  failures: ImportFailure[];
  started(total: number): void;
  progressed(failure?: ImportFailure): void;
  finished(): void;
}

export const useImportStore = create<ImportState>((set) => ({
  active: false,
  done: 0,
  total: 0,
  failures: [],
  started: (total) =>
    set((s) => (s.active ? { total: s.total + total } : { active: true, done: 0, total, failures: [] })),
  progressed: (failure) =>
    set((s) => ({ done: s.done + 1, failures: failure ? [...s.failures, failure] : s.failures })),
  finished: () => set((s) => (s.done >= s.total ? { active: false } : s)),
}));
