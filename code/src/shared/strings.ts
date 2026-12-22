/** Every user-visible string (UI is English only, G3). Main and renderer both read from here. */
export const strings = {
  appName: 'Spread Designer',
  menu: {
    file: 'File',
    edit: 'Edit',
    view: 'View',
    window: 'Window',
    help: 'Help',
    theme: 'Theme',
  },
  actions: {
    'view.toggleLeftPanel': 'Show/Hide Photos Panel',
    'view.toggleRightPanel': 'Show/Hide Properties Panel',
    'view.toggleBottomPanel': 'Show/Hide Spreads Strip',
    'view.theme.system': 'Use System Setting',
    'view.theme.light': 'Light',
    'view.theme.dark': 'Dark',
    'help.shortcuts': 'Keyboard Shortcuts',
  },
  panels: {
    photos: 'Photos',
    properties: 'Properties',
    spreads: 'Spreads',
    spread: 'Spread',
  },
  empty: {
    photos: 'No photos yet. Import a folder to get started.',
    properties: 'Select a photo, frame or text to see its properties.',
    spreads: 'The album has no spreads yet.',
    spread: 'Create or open a project to start designing.',
  },
  shortcuts: {
    title: 'Keyboard Shortcuts',
    close: 'Close',
    showWith: 'Press ? at any time to show this list.',
  },
} as const;
