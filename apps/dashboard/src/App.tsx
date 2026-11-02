import { useEffect, useState } from 'react';
import lockupDark from '../../../brand/logo/lockup-horizontal-dark.svg';
import lockupLight from '../../../brand/logo/lockup-horizontal-light.svg';

type Theme = 'dark' | 'light';
type Health =
  { state: 'loading' } | { state: 'ok'; database: string; version: string } | { state: 'error'; message: string };

const THEME_KEY = 'petra-city-dashboard-theme';

function readSavedTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function App() {
  const [theme, setTheme] = useState<Theme>(readSavedTheme);
  const [health, setHealth] = useState<Health>({ state: 'loading' });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage may be blocked; the theme still applies for this visit.
    }
  }, [theme]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as { database?: string; version?: string };
        setHealth({ state: 'ok', database: body.database ?? 'unknown', version: body.version ?? 'unknown' });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setHealth({ state: 'error', message: error instanceof Error ? error.message : 'Request failed' });
        }
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="shell">
      <header className="top">
        <img src={theme === 'dark' ? lockupDark : lockupLight} alt="Petra City" className="lockup" />
        <button type="button" className="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </button>
      </header>

      <main className="content">
        <p className="eyebrow">Dashboard</p>
        <h1>Content management</h1>
        <p className="lede">This is the Phase 0 skeleton. Trails, places, events and alerts arrive in Phase 1.</p>

        <section className="card" aria-live="polite">
          <h2>API status</h2>
          {health.state === 'loading' && <p className="muted">Checking…</p>}
          {health.state === 'ok' && (
            <p>
              <span className="badge ok">Online</span> version {health.version}, database {health.database}
            </p>
          )}
          {health.state === 'error' && (
            <p>
              <span className="badge attention">Offline</span> {health.message}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
