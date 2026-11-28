import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import { installMatchMedia, setViewportWidth } from './viewport';

// Files marked `@vitest-environment node` (e.g. firebase.emu.test.ts) have no DOM.
const hasDom = typeof window !== 'undefined';

if (hasDom) installMatchMedia();

// findBy*/waitFor default to 1 s; lazy route chunks can take longer to transform when the whole
// suite runs in parallel. A longer ceiling only matters on failure; passing tests still return early.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  if (!hasDom) return;
  cleanup();
  setViewportWidth(375);
  document.documentElement.removeAttribute('data-theme');
  window.localStorage.clear();
  window.sessionStorage.clear();
});
