import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { installMatchMedia, setViewportWidth } from './viewport';

installMatchMedia();

afterEach(() => {
  cleanup();
  setViewportWidth(375);
  document.documentElement.removeAttribute('data-theme');
  window.localStorage.clear();
});
