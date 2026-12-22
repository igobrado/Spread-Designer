import { create } from 'zustand';

/** Installed font families (T1), read once from `queryLocalFonts`. */
interface FontState {
  families: string[];
  installed: ReadonlySet<string>;
  /** False until the list is read; missing-font warnings wait for it. */
  loaded: boolean;
}

/** Used when the system list cannot be read, so the picker is never empty. */
const FALLBACK = ['Arial', 'Georgia', 'Helvetica', 'Times New Roman', 'Verdana'];

export const useFonts = create<FontState>(() => ({
  families: FALLBACK,
  installed: new Set(),
  loaded: false,
}));

interface LocalFont {
  family: string;
}
type QueryLocalFonts = () => Promise<LocalFont[]>;

let started = false;

/** Reads the installed fonts in the background; safe to call more than once. */
export function loadFonts(): void {
  if (started) return;
  started = true;
  const query = (window as unknown as { queryLocalFonts?: QueryLocalFonts }).queryLocalFonts;
  if (!query) return;
  query()
    .then((fonts) => {
      const families = [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
      if (families.length) useFonts.setState({ families, installed: new Set(families), loaded: true });
    })
    .catch(() => undefined);
}
