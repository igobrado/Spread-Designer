import { Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import { actionLabel, actions, themeActions, type ActionDef, type ThemeSource } from '@shared/actions';
import { IpcChannel } from '@shared/ipc';
import { strings } from '@shared/strings';

interface MenuDeps {
  getWindow(): BrowserWindow | undefined;
  getTheme(): ThemeSource;
  setTheme(theme: ThemeSource): void;
  getRecent(): string[];
  openRecent(path: string): void;
  /** Actions main carries out itself instead of sending them to the window. */
  inMain?: Partial<Record<ActionDef['id'], () => void>>;
}

function themeOf(action: ActionDef): ThemeSource | undefined {
  return (Object.keys(themeActions) as ThemeSource[]).find((t) => themeActions[t] === action.id);
}

function itemFor(action: ActionDef, deps: MenuDeps): MenuItemConstructorOptions {
  const theme = themeOf(action);
  if (theme) {
    return {
      id: action.id,
      label: actionLabel(action.id),
      type: 'radio',
      checked: deps.getTheme() === theme,
      click: () => deps.setTheme(theme),
    };
  }
  return {
    id: action.id,
    label: actionLabel(action.id),
    ...(action.accelerator ? { accelerator: action.accelerator } : {}),
    click: () => {
      const own = deps.inMain?.[action.id];
      if (own) own();
      else deps.getWindow()?.webContents.send(IpcChannel.actionRun, action.id);
    },
  };
}

export function buildMenu(deps: MenuDeps, platform: string = process.platform): Menu {
  const of = (menu: ActionDef['menu']): ActionDef[] => actions.filter((a) => a.menu === menu);
  const viewItems = of('view');

  const template: MenuItemConstructorOptions[] = [
    ...(platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    {
      label: strings.menu.file,
      submenu: [
        ...of('file')
          .slice(0, 2)
          .map((a) => itemFor(a, deps)),
        {
          label: strings.menu.openRecent,
          submenu: deps.getRecent().length
            ? deps.getRecent().map((path) => ({ label: path, click: () => deps.openRecent(path) }))
            : [{ label: strings.menu.noRecent, enabled: false }],
        },
        { type: 'separator' },
        ...of('file')
          .slice(2)
          .map((a) => itemFor(a, deps)),
        { type: 'separator' },
        platform === 'darwin' ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: strings.menu.edit,
      submenu: [
        // Undo and redo go to the renderer: the project's history, or the focused text field's.
        ...of('edit').map((a) => itemFor(a, deps)),
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: strings.menu.view,
      submenu: [
        ...viewItems.filter((a) => !a.group).map((a) => itemFor(a, deps)),
        { type: 'separator' },
        { label: strings.menu.theme, submenu: viewItems.filter((a) => a.group).map((a) => itemFor(a, deps)) },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
      ],
    },
    { label: strings.menu.photo, submenu: of('photo').map((a) => itemFor(a, deps)) },
    { label: strings.menu.album, submenu: of('album').map((a) => itemFor(a, deps)) },
    { label: strings.menu.window, role: 'windowMenu' },
    { label: strings.menu.help, role: 'help', submenu: of('help').map((a) => itemFor(a, deps)) },
  ];
  return Menu.buildFromTemplate(template);
}
