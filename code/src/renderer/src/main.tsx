import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from './shell/AppShell';
import './styles/tokens.css';
import './styles/app.css';

// Errors nobody caught go to the local log (G8), so a problem can be traced afterwards.
const describe = (value: unknown): string =>
  value instanceof Error ? `${value.message}\n${value.stack ?? ''}` : String(value);
window.addEventListener('error', (e) => window.api.app.logError(describe(e.error ?? e.message)));
window.addEventListener('unhandledrejection', (e) => window.api.app.logError(describe(e.reason)));

const setTheme = (theme: string): void => {
  document.documentElement.dataset['theme'] = theme;
};
window.api.theme.onChange(setTheme);
void window.api.theme.get().then(setTheme);

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <AppShell />
  </StrictMode>,
);
