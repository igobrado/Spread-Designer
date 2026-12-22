import { useEffect, useMemo } from 'react';
import type { OpenedProject } from '@shared/ipc';
import { strings } from '@shared/strings';
import { Autosaver } from '@shared/autosave';
import { useProjectStore } from './store';

/** Wires the open project to disk: autosave, Save, Save As, Open and flush before close. */
export function useProjectFile(): {
  open(): Promise<void>;
  openPath(path: string): Promise<void>;
  save(): Promise<void>;
  saveAs(): Promise<void>;
} {
  const autosaver = useMemo(
    () =>
      new Autosaver(async () => {
        const { path, project, setSave } = useProjectStore.getState();
        if (!path || !project) return;
        setSave({ kind: 'saving' });
        try {
          await window.api.project.save(path, project);
          setSave({ kind: 'saved', at: new Date() });
        } catch (error) {
          setSave({ kind: 'error', message: (error as Error).message });
          throw error;
        }
      }),
    [],
  );

  useEffect(() => {
    const unsubscribe = useProjectStore.subscribe((state, prev) => {
      if (state.revision !== prev.revision && state.revision > 0) autosaver.changed();
    });
    const offFlush = window.api.project.onFlushRequest(() => autosaver.flush().catch(() => undefined));
    return () => {
      unsubscribe();
      offFlush();
      autosaver.dispose();
    };
  }, [autosaver]);

  return useMemo(() => {
    const load = (opened: OpenedProject | null): void => {
      if (opened) useProjectStore.getState().load(opened.path, opened.project);
    };
    const report = (error: unknown): void => {
      useProjectStore
        .getState()
        .setSave({ kind: 'error', message: `${strings.project.openFailed}: ${(error as Error).message}` });
    };
    return {
      open: async () => {
        await autosaver.flush().catch(() => undefined);
        load(await window.api.project.open().catch((e: unknown) => (report(e), null)));
      },
      openPath: async (path: string) => {
        await autosaver.flush().catch(() => undefined);
        load(await window.api.project.openPath(path).catch((e: unknown) => (report(e), null)));
      },
      save: async () => {
        await autosaver.flush().catch(() => undefined);
      },
      saveAs: async () => {
        const { project } = useProjectStore.getState();
        if (!project) return;
        await autosaver.flush().catch(() => undefined);
        const path = await window.api.project.saveAs(project);
        if (path) useProjectStore.getState().load(path, project);
      },
    };
  }, [autosaver]);
}
