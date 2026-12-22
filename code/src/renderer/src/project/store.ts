import { create } from 'zustand';
import { History } from '@shared/history';
import type { Project } from '@shared/model';

export type SaveState =
  { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; at: Date } | { kind: 'error'; message: string };

export interface UpdateOptions {
  /** False for background updates (import batches, faces): they are not undo steps. Default true. */
  record?: boolean;
}

interface ProjectState {
  path: string | undefined;
  project: Project | undefined;
  /** Increments on every change, so autosave can react without deep comparison. */
  revision: number;
  /** Increments every time a project is opened or created, also when the same file is reopened. */
  loads: number;
  save: SaveState;
  canUndo: boolean;
  canRedo: boolean;
  load(path: string, project: Project): void;
  update(recipe: (project: Project) => Project, options?: UpdateOptions): void;
  undo(): void;
  redo(): void;
  setSave(save: SaveState): void;
}

/** Undo history of the open project, for the whole session (E9). */
const history = new History<Project>();

export const useProjectStore = create<ProjectState>((set) => {
  const flags = (): Pick<ProjectState, 'canUndo' | 'canRedo'> => ({
    canUndo: history.canUndo,
    canRedo: history.canRedo,
  });
  const step = (move: (p: Project) => Project | undefined): void =>
    set((state) => {
      if (!state.project) return state;
      const project = move(state.project);
      return project ? { project, revision: state.revision + 1, ...flags() } : state;
    });

  return {
    path: undefined,
    project: undefined,
    revision: 0,
    loads: 0,
    save: { kind: 'idle' },
    canUndo: false,
    canRedo: false,
    load: (path, project) => {
      history.clear();
      set((s) => ({
        path,
        project,
        revision: 0,
        loads: s.loads + 1,
        save: { kind: 'saved', at: new Date() },
        ...flags(),
      }));
    },
    update: (recipe, options) =>
      set((state) => {
        if (!state.project) return state;
        const project = history.change(state.project, recipe, options?.record ?? true);
        // A recipe that changes nothing returns the same object: no new revision, no autosave.
        return project === state.project ? state : { project, revision: state.revision + 1, ...flags() };
      }),
    undo: () => step((p) => history.undo(p)),
    redo: () => step((p) => history.redo(p)),
    setSave: (save) => set({ save }),
  };
});
