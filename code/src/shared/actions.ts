/**
 * Registry of user actions and their shortcuts (E11). The app menu and the shortcut list are
 * generated from this table, so a shortcut is defined in exactly one place.
 */
import { strings } from './strings';

export type ActionId = keyof typeof strings.actions;

export type MenuId = 'file' | 'edit' | 'view' | 'photo' | 'album' | 'help';

export interface ActionDef {
  id: ActionId;
  /** Omitted for keys handled only in the renderer (single keys would block typing as accelerators). */
  menu?: MenuId;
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
  { id: 'file.importFolder', menu: 'file' },
  { id: 'file.export', menu: 'file', accelerator: 'CmdOrCtrl+E' },
  { id: 'file.exportPackage', menu: 'file' },
  { id: 'file.openPackage', menu: 'file' },
  { id: 'edit.undo', menu: 'edit', accelerator: 'CmdOrCtrl+Z' },
  { id: 'edit.redo', menu: 'edit', accelerator: 'CmdOrCtrl+Shift+Z' },
  { id: 'view.library', menu: 'view', accelerator: 'CmdOrCtrl+1' },
  { id: 'view.design', menu: 'view', accelerator: 'CmdOrCtrl+2' },
  { id: 'view.review', menu: 'view', accelerator: 'CmdOrCtrl+3' },
  { id: 'view.toggleLeftPanel', menu: 'view', accelerator: 'F7' },
  { id: 'view.toggleRightPanel', menu: 'view', accelerator: 'F8' },
  { id: 'view.toggleBottomPanel', menu: 'view', accelerator: 'F6' },
  { id: 'view.zoomIn', menu: 'view', accelerator: 'CmdOrCtrl+=' },
  { id: 'view.zoomOut', menu: 'view', accelerator: 'CmdOrCtrl+-' },
  { id: 'view.zoomFit', menu: 'view', accelerator: 'CmdOrCtrl+0' },
  { id: 'view.prevSpread', menu: 'view', accelerator: 'PageUp', rendererKey: '←' },
  { id: 'view.nextSpread', menu: 'view', accelerator: 'PageDown', rendererKey: '→' },
  { id: 'view.theme.system', menu: 'view', group: 'theme' },
  { id: 'view.theme.light', menu: 'view', group: 'theme' },
  { id: 'view.theme.dark', menu: 'view', group: 'theme' },
  { id: 'photo.rate', rendererKey: '0–5' },
  { id: 'photo.color', rendererKey: '6–9' },
  { id: 'photo.hero', rendererKey: 'H' },
  { id: 'photo.cameraClocks', menu: 'photo' },
  { id: 'photo.relink', menu: 'photo' },
  { id: 'photo.replaceEdited', menu: 'photo' },
  { id: 'photo.remove', menu: 'photo', rendererKey: 'Delete' },
  { id: 'album.autoDesign', menu: 'album', accelerator: 'CmdOrCtrl+Shift+D' },
  { id: 'layout.nextVariant', menu: 'album', accelerator: 'CmdOrCtrl+L' },
  { id: 'layout.prevVariant', menu: 'album', accelerator: 'CmdOrCtrl+Shift+L' },
  { id: 'frame.remove', rendererKey: 'Delete' },
  { id: 'spread.toggleMode', menu: 'album', accelerator: 'CmdOrCtrl+Shift+F' },
  { id: 'frame.bringForward', menu: 'edit', accelerator: 'CmdOrCtrl+]' },
  { id: 'frame.sendBackward', menu: 'edit', accelerator: 'CmdOrCtrl+[' },
  { id: 'frame.lock', menu: 'edit', accelerator: 'CmdOrCtrl+K' },
  { id: 'view.overview', menu: 'view', accelerator: 'CmdOrCtrl+Shift+O' },
  { id: 'album.addSpread', menu: 'album', accelerator: 'CmdOrCtrl+Shift+N' },
  { id: 'album.deleteSpread', menu: 'album' },
  { id: 'layout.saveTemplate', menu: 'album' },
  { id: 'text.add', menu: 'edit', accelerator: 'CmdOrCtrl+T' },
  { id: 'album.changeFormat', menu: 'album' },
  { id: 'lab.profiles', menu: 'album' },
  { id: 'help.shortcuts', menu: 'help', accelerator: 'CmdOrCtrl+/', rendererKey: '?' },
  { id: 'help.checkUpdates', menu: 'help' },
  { id: 'help.showLogs', menu: 'help' },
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
