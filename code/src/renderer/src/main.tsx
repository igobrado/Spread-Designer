import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { followTheme } from './lib/theme';
import { AppShell } from './shell/AppShell';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/app.css';

// Errors nobody caught go to the local log (G8), so a problem can be traced afterwards.
const describe = (value: unknown): string =>
  value instanceof Error ? `${value.message}\n${value.stack ?? ''}` : String(value);
window.addEventListener('error', (e) => window.api.app.logError(describe(e.error ?? e.message)));
window.addEventListener('unhandledrejection', (e) => window.api.app.logError(describe(e.reason)));

followTheme();

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <AppShell />
  </StrictMode>,
);
