import { create } from 'zustand';

/** Editor view state (not saved): which spread is open, which frame is selected or being cropped. */
interface EditorState {
  spreadIndex: number;
  /** Selected frame on the open spread. */
  selectedFrameId: string | undefined;
  /** Selected text box on the open spread (T1); a frame and a text are never both selected. */
  selectedTextId: string | undefined;
  /** Text box whose text is being typed. */
  editingTextId: string | undefined;
  /** Eyedropper waiting for a click on a photo: where the picked colour goes (T2). */
  eyedropper: 'spread' | 'project' | 'text' | undefined;
  /** Frame whose photo is being panned and zoomed (double-click). */
  cropFrameId: string | undefined;
  /** Short message shown over the spread, e.g. why a drop did nothing. */
  notice: string | undefined;
  /** The album overview (E8) is shown instead of the open spread. */
  overview: boolean;
  setOverview(overview: boolean): void;
  selectText(id: string | undefined): void;
  setEditingText(id: string | undefined): void;
  setEyedropper(target: EditorState['eyedropper']): void;
  setSpread(index: number): void;
  step(delta: number, count: number): void;
  selectFrame(id: string | undefined): void;
  setCropFrame(id: string | undefined): void;
  showNotice(text: string | undefined): void;
}

let noticeTimer: ReturnType<typeof setTimeout> | undefined;
const NOTICE_MS = 3000;

export const useEditorStore = create<EditorState>((set) => ({
  spreadIndex: 0,
  selectedFrameId: undefined,
  cropFrameId: undefined,
  notice: undefined,
  overview: false,
  selectedTextId: undefined,
  editingTextId: undefined,
  eyedropper: undefined,
  setOverview: (overview) => set({ overview }),
  selectText: (selectedTextId) =>
    set((s) => ({
      selectedTextId,
      selectedFrameId: selectedTextId ? undefined : s.selectedFrameId,
      cropFrameId: selectedTextId ? undefined : s.cropFrameId,
      editingTextId: s.editingTextId === selectedTextId ? s.editingTextId : undefined,
    })),
  setEditingText: (editingTextId) =>
    set((s) => ({ editingTextId, selectedTextId: editingTextId ?? s.selectedTextId })),
  setEyedropper: (eyedropper) => set({ eyedropper }),
  setSpread: (spreadIndex) =>
    set({
      spreadIndex,
      selectedFrameId: undefined,
      cropFrameId: undefined,
      selectedTextId: undefined,
      editingTextId: undefined,
    }),
  step: (delta, count) =>
    set((s) => ({
      spreadIndex: Math.min(Math.max(0, s.spreadIndex + delta), Math.max(0, count - 1)),
      selectedFrameId: undefined,
      cropFrameId: undefined,
      selectedTextId: undefined,
      editingTextId: undefined,
    })),
  selectFrame: (selectedFrameId) =>
    set((s) => ({
      selectedFrameId,
      cropFrameId: s.cropFrameId === selectedFrameId ? s.cropFrameId : undefined,
      selectedTextId: selectedFrameId ? undefined : s.selectedTextId,
      editingTextId: selectedFrameId ? undefined : s.editingTextId,
    })),
  setCropFrame: (cropFrameId) =>
    set((s) => ({ cropFrameId, selectedFrameId: cropFrameId ?? s.selectedFrameId })),
  showNotice: (notice) => {
    clearTimeout(noticeTimer);
    set({ notice });
    if (notice) noticeTimer = setTimeout(() => set({ notice: undefined }), NOTICE_MS);
  },
}));
