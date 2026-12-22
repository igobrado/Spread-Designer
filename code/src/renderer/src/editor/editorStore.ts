import { create } from 'zustand';

/** Editor view state (not saved): which spread is open. */
interface EditorState {
  spreadIndex: number;
  setSpread(index: number): void;
  step(delta: number, count: number): void;
}

export const useEditorStore = create<EditorState>((set) => ({
  spreadIndex: 0,
  setSpread: (spreadIndex) => set({ spreadIndex }),
  step: (delta, count) =>
    set((s) => ({ spreadIndex: Math.min(Math.max(0, s.spreadIndex + delta), Math.max(0, count - 1)) })),
}));
