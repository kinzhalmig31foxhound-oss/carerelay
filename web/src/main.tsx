import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Atkinson Hyperlegible Next (OFL-1.1, Braille Institute), self-hosted variable font, weights 200-800,
// font-display: swap; the browser loads only the latin / latin-ext file it needs (unicode-range).
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
// Instrument Serif (OFL-1.1), self-hosted, latin, 400 + italic: screen titles and the welcome hero.
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './styles/app.css';
import { App } from './App';
import { applyTheme } from './theme';

// Light only (owner decision, 29 Nov): the design is light and airy; dark mode is switched off.
applyTheme('light');

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root not found');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Firebase is loaded after the first render, in its own chunk (11.3 performance budget).
// initFirebase() runs App Check first; Remote Config then fetches with in-app defaults.
void import('./firebase')
  .then(({ initFirebase, loadRemoteConfig }) => {
    initFirebase();
    return loadRemoteConfig();
  })
  .catch((error: unknown) => {
    if (import.meta.env.DEV) console.warn('[firebase] init failed', error);
  });
