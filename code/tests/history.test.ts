import { describe, expect, it } from 'vitest';
import { History } from '@shared/history';

interface Doc {
  name: string;
  photos: { id: string; rating?: number; faces: number[] }[];
  settings: { gap: number; offsets?: Record<string, number> };
}

const start = (): Doc => ({
  name: 'Album',
  photos: [
    { id: 'a', faces: [] },
    { id: 'b', rating: 2, faces: [] },
  ],
  settings: { gap: 3 },
});

describe('undo and redo with patches (E9)', () => {
  it('undo and redo return exactly the earlier states', () => {
    const h = new History<Doc>();
    const s0 = start();
    const s1 = h.change(s0, (d) => ({ ...d, name: 'Wedding' }));
    const s2 = h.change(s1, (d) => ({ ...d, photos: [...d.photos, { id: 'c', faces: [] }] }));
    const s3 = h.change(s2, (d) => ({
      ...d,
      photos: d.photos.map((p) => (p.id === 'b' ? { id: 'b', faces: [] } : p)),
      settings: { ...d.settings, offsets: { A: 60 } },
    }));
    const s4 = h.change(s3, (d) => ({ ...d, photos: d.photos.slice(1) }));

    const u3 = h.undo(s4)!;
    expect(u3).toEqual(s3);
    const u2 = h.undo(u3)!;
    expect(u2).toEqual(s2);
    expect('rating' in u2.photos[1]!).toBe(true);
    const u1 = h.undo(u2)!;
    expect(u1).toEqual(s1);
    const u0 = h.undo(u1)!;
    expect(u0).toEqual(s0);
    expect(h.undo(u0)).toBeUndefined();

    const r1 = h.redo(u0)!;
    expect(r1).toEqual(s1);
    const r2 = h.redo(r1)!;
    const r3 = h.redo(r2)!;
    const r4 = h.redo(r3)!;
    expect(r4).toEqual(s4);
    expect(h.redo(r4)).toBeUndefined();
  });

  it('a new change clears redo', () => {
    const h = new History<Doc>();
    const s1 = h.change(start(), (d) => ({ ...d, name: 'X' }));
    const u = h.undo(s1)!;
    h.change(u, (d) => ({ ...d, name: 'Y' }));
    expect(h.canRedo).toBe(false);
  });

  it('undo keeps later changes that were not recorded (background updates)', () => {
    const h = new History<Doc>();
    const rated = h.change(start(), (d) => ({
      ...d,
      photos: d.photos.map((p) => (p.id === 'a' ? { ...p, rating: 5 } : p)),
    }));
    const withFaces = h.change(
      rated,
      (d) => ({ ...d, photos: d.photos.map((p) => ({ ...p, faces: [1] })) }),
      { record: false },
    );
    const undone = h.undo(withFaces)!;
    expect(undone.photos[0]).toEqual({ id: 'a', faces: [1] });
    expect(undone.photos[1]!.faces).toEqual([1]);
  });

  it('records nothing when the recipe returns the same state', () => {
    const h = new History<Doc>();
    const s = start();
    expect(h.change(s, (d) => d)).toBe(s);
    expect(h.canUndo).toBe(false);
  });
});

describe('merged steps', () => {
  it('changes with the same merge key in a row are one undo step', () => {
    const h = new History<{ n: number; name: string }>();
    let s = { n: 0, name: 'a' };
    s = h.change(s, (d) => ({ ...d, name: 'b' }));
    for (let i = 1; i <= 5; i++) s = h.change(s, (d) => ({ ...d, n: i }), { merge: 'drag-1' });
    s = h.change(s, (d) => ({ ...d, n: 9 }), { merge: 'drag-2' });
    expect(s.n).toBe(9);
    s = h.undo(s)!;
    expect(s).toEqual({ n: 5, name: 'b' });
    s = h.undo(s)!;
    expect(s).toEqual({ n: 0, name: 'b' });
    s = h.redo(s)!;
    // A redone step is closed: the same key starts a new step.
    s = h.change(s, (d) => ({ ...d, n: 6 }), { merge: 'drag-1' });
    expect(h.undo(s)).toEqual({ n: 5, name: 'b' });
  });
});
