import { create } from 'zustand';

/** Editor view state (not saved): which spread is open, which frame is selected or being cropped. */
interface EditorState {
  spreadIndex: number;
  /** Selected frame on the open spread. */
  selectedFrameId: string | undefined;
  /** Frame whose photo is being panned and zoomed (double-click). */
  cropFrameId: string | undefined;
  /** Short message shown over the spread, e.g. why a drop did nothing. */
  notice: string | undefined;
  /** The album overview (E8) is shown instead of the open spread. */
  overview: boolean;
  setOverview(overview: boolean): void;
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
  setOverview: (overview) => set({ overview }),
  setSpread: (spreadIndex) => set({ spreadIndex, selectedFrameId: undefined, cropFrameId: undefined }),
  step: (delta, count) =>
    set((s) => ({
      spreadIndex: Math.min(Math.max(0, s.spreadIndex + delta), Math.max(0, count - 1)),
      selectedFrameId: undefined,
      cropFrameId: undefined,
    })),
  selectFrame: (selectedFrameId) =>
    set((s) => ({
      selectedFrameId,
      cropFrameId: s.cropFrameId === selectedFrameId ? s.cropFrameId : undefined,
    })),
  setCropFrame: (cropFrameId) =>
    set((s) => ({ cropFrameId, selectedFrameId: cropFrameId ?? s.selectedFrameId })),
  showNotice: (notice) => {
    clearTimeout(noticeTimer);
    set({ notice });
    if (notice) noticeTimer = setTimeout(() => set({ notice: undefined }), NOTICE_MS);
  },
}));
