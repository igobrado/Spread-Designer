import { create } from 'zustand';
import type { Project } from '@shared/model';

export type SaveState =
  { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; at: Date } | { kind: 'error'; message: string };

interface ProjectState {
  path: string | undefined;
  project: Project | undefined;
  /** Increments on every change, so autosave can react without deep comparison. */
  revision: number;
  /** Increments every time a project is opened or created, also when the same file is reopened. */
  loads: number;
  save: SaveState;
  load(path: string, project: Project): void;
  update(recipe: (project: Project) => Project): void;
  setSave(save: SaveState): void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  path: undefined,
  project: undefined,
  revision: 0,
  loads: 0,
  save: { kind: 'idle' },
  load: (path, project) =>
    set((s) => ({ path, project, revision: 0, loads: s.loads + 1, save: { kind: 'saved', at: new Date() } })),
  update: (recipe) =>
    set((state) => {
      if (!state.project) return state;
      const project = recipe(state.project);
      // A recipe that changes nothing returns the same object: no new revision, no autosave.
      return project === state.project ? state : { project, revision: state.revision + 1 };
    }),
  setSave: (save) => set({ save }),
}));
