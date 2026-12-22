import { useEffect, useState, type JSX } from 'react';

export function App(): JSX.Element {
  const [version, setVersion] = useState<string>();

  useEffect(() => {
    void window.api.app.getVersion().then(setVersion);
  }, []);

  return (
    <main>
      <h1>Spread Designer</h1>
      {version && <p data-testid="app-version">v{version}</p>}
    </main>
  );
}
