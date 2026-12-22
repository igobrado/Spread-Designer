/**
 * Registry of user actions and their shortcuts (E11). The app menu and the shortcut list are
 * generated from this table, so a shortcut is defined in exactly one place.
 */
import { strings } from './strings';

export type ActionId = keyof typeof strings.actions;

export type MenuId = 'file' | 'view' | 'help';

export interface ActionDef {
  id: ActionId;
  menu: MenuId;
  /** Electron accelerator; `CmdOrCtrl` is ⌘ on macOS and Ctrl on Windows. */
  accelerator?: string;
  /** Shown in the shortcut list when the key is handled in the renderer rather than by the menu. */
  rendererKey?: string;
  /** Radio group inside the menu, e.g. the theme choice. */
  group?: 'theme';
}

export const actions: readonly ActionDef[] = [
  { id: 'file.new', menu: 'file', accelerator: 'CmdOrCtrl+N' },
  { id: 'file.open', menu: 'file', accelerator: 'CmdOrCtrl+O' },
  { id: 'file.save', menu: 'file', accelerator: 'CmdOrCtrl+S' },
  { id: 'file.saveAs', menu: 'file', accelerator: 'CmdOrCtrl+Shift+S' },
  { id: 'file.import', menu: 'file', accelerator: 'CmdOrCtrl+Shift+I' },
  { id: 'view.toggleLeftPanel', menu: 'view', accelerator: 'F7' },
  { id: 'view.toggleRightPanel', menu: 'view', accelerator: 'F8' },
  { id: 'view.toggleBottomPanel', menu: 'view', accelerator: 'F6' },
  { id: 'view.theme.system', menu: 'view', group: 'theme' },
  { id: 'view.theme.light', menu: 'view', group: 'theme' },
  { id: 'view.theme.dark', menu: 'view', group: 'theme' },
  { id: 'help.shortcuts', menu: 'help', accelerator: 'CmdOrCtrl+/', rendererKey: '?' },
];

export function actionLabel(id: ActionId): string {
  return strings.actions[id];
}

/** Human-readable shortcut for the given platform, e.g. `CmdOrCtrl+/` → `⌘/` or `Ctrl+/`. */
export function formatAccelerator(accelerator: string, platform: string): string {
  const mac = platform === 'darwin';
  const parts = accelerator.split('+').map((part) => {
    switch (part) {
      case 'CmdOrCtrl':
      case 'CommandOrControl':
        return mac ? '⌘' : 'Ctrl';
      case 'Shift':
        return mac ? '⇧' : 'Shift';
      case 'Alt':
      case 'Option':
        return mac ? '⌥' : 'Alt';
      default:
        return part;
    }
  });
  return parts.join(mac ? '' : '+');
}

export type ThemeSource = 'system' | 'light' | 'dark';

export const themeActions: Record<ThemeSource, ActionId> = {
  system: 'view.theme.system',
  light: 'view.theme.light',
  dark: 'view.theme.dark',
};
