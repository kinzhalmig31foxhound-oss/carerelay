import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Atkinson Hyperlegible (OFL-1.1), self-hosted, latin subset, weights 400 + 700, font-display: swap.
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './styles/app.css';
import { App } from './App';
import { applyStoredTheme } from './theme';

applyStoredTheme();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root not found');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
