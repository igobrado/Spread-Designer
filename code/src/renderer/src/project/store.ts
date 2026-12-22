import { create } from 'zustand';
import type { Project } from '@shared/model';

export type SaveState =
  { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; at: Date } | { kind: 'error'; message: string };

interface ProjectState {
  path: string | undefined;
  project: Project | undefined;
  /** Increments on every change, so autosave can react without deep comparison. */
  revision: number;
  save: SaveState;
  load(path: string, project: Project): void;
  update(recipe: (project: Project) => Project): void;
  setSave(save: SaveState): void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  path: undefined,
  project: undefined,
  revision: 0,
  save: { kind: 'idle' },
  load: (path, project) => set({ path, project, revision: 0, save: { kind: 'saved', at: new Date() } }),
  update: (recipe) =>
    set((state) =>
      state.project ? { project: recipe(state.project), revision: state.revision + 1 } : state,
    ),
  setSave: (save) => set({ save }),
}));
