import '@fontsource/arimo/latin-400.css';
import '@fontsource/arimo/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import './tokens.css';
import './app.css';
import './i18n.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
