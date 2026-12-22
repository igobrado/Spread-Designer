import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from './shell/AppShell';
import './styles/tokens.css';
import './styles/app.css';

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
