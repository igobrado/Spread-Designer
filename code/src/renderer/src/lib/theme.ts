import { create } from 'zustand';
import type { ResolvedTheme } from '@shared/ipc';

/** The theme in use. Main decides it (menu, button or the OS); this follows. */
export const useTheme = create<{ theme: ResolvedTheme }>(() => ({ theme: 'dark' }));

export function followTheme(): void {
  const show = (theme: ResolvedTheme): void => {
    document.documentElement.dataset['theme'] = theme;
    useTheme.setState({ theme });
  };
  window.api.theme.onChange(show);
  void window.api.theme.get().then(show);
}
