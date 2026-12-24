import { create } from 'zustand';

export type AppModule = 'library' | 'design' | 'review';

/** What a colour picked from a photo is for (T2, T5). */
export type EyedropperTarget = 'spread' | 'project' | 'text' | 'border';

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
  eyedropper: EyedropperTarget | undefined;
  /** Frame whose photo is being panned and zoomed (double-click). */
  cropFrameId: string | undefined;
  /** Short message shown over the spread, e.g. why a drop did nothing. */
  notice: string | undefined;
  /** Which part of the app fills the window: photos, the open spread or the whole album (E8). */
  module: AppModule;
  setModule(module: AppModule): void;
  /** Trim, safe-zone and fold guides are drawn over the spread (E6). */
  guides: boolean;
  toggleGuides(): void;
  /** The rows of layouts above the spread are open (A4). */
  layoutsShown: boolean;
  toggleLayouts(): void;
  selectText(id: string | undefined): void;
  setEditingText(id: string | undefined): void;
  setEyedropper(target: EditorState['eyedropper']): void;
  setSpread(index: number): void;
  /** Opens a spread with one of its frames selected. */
  openFrame(index: number, frameId: string): void;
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
  module: 'design',
  selectedTextId: undefined,
  editingTextId: undefined,
  eyedropper: undefined,
  setModule: (module) => set({ module }),
  guides: true,
  toggleGuides: () => set((s) => ({ guides: !s.guides })),
  layoutsShown: false,
  toggleLayouts: () => set((s) => ({ layoutsShown: !s.layoutsShown })),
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
  openFrame: (spreadIndex, selectedFrameId) =>
    set((s) => ({
      spreadIndex,
      selectedFrameId,
      cropFrameId: s.cropFrameId === selectedFrameId ? s.cropFrameId : undefined,
      selectedTextId: undefined,
      editingTextId: undefined,
    })),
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
