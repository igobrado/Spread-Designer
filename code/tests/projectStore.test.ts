import { describe, expect, it } from 'vitest';
import { markPhotos } from '@shared/photoBrowser';
import { addImportedPhotos } from '@shared/photos';
import { createProject } from '@shared/project';
import { useProjectStore } from '../src/renderer/src/project/store';
import { fraveroProfile } from './helpers';

const imported = (name: string) => ({
  path: `/s/${name}.jpg`,
  size: 1,
  mtime: 1,
  quickHash: 'a'.repeat(40),
  widthPx: 3,
  heightPx: 2,
  faces: [],
});

describe('project store undo and redo (E9)', () => {
  it('undo and redo restore exactly the earlier project; background updates are not steps', () => {
    const store = useProjectStore.getState();
    const base = createProject(
      { name: 'A', profile: fraveroProfile(), productId: 'soft-book', formatId: '30x20' },
      'id',
    );
    store.load('/tmp/a.sdalbum', base);
    store.update(
      (p) =>
        addImportedPhotos(
          p,
          [imported('a'), imported('b')],
          (() => {
            let n = 0;
            return () => `p${n++}`;
          })(),
        ),
      { record: false },
    );
    const imported2 = useProjectStore.getState().project!;
    expect(useProjectStore.getState().canUndo).toBe(false);

    store.update((p) => markPhotos(p, new Set(['p0']), { kind: 'rating', value: 5 }));
    const rated = useProjectStore.getState().project!;
    store.update((p) => ({ ...p, name: 'B' }));
    const renamed = useProjectStore.getState().project!;

    store.undo();
    expect(useProjectStore.getState().project).toEqual(rated);
    store.undo();
    expect(useProjectStore.getState().project).toEqual(imported2);
    expect(useProjectStore.getState().canUndo).toBe(false);
    store.redo();
    store.redo();
    expect(useProjectStore.getState().project).toEqual(renamed);
    expect(useProjectStore.getState().canRedo).toBe(false);

    const revision = useProjectStore.getState().revision;
    store.undo();
    expect(useProjectStore.getState().revision).toBe(revision + 1); // undo is saved like any change

    store.load('/tmp/b.sdalbum', base);
    expect(useProjectStore.getState().canUndo).toBe(false);
  });
});
