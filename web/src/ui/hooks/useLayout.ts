import { useSyncExternalStore } from 'react';

/**
 * MASTER_GUIDE 9.5 window classes. Must match the Tailwind breakpoints in styles/app.css
 * (--breakpoint-medium: 37.5rem = 600px, --breakpoint-expanded: 64rem = 1024px).
 */
export type LayoutClass = 'compact' | 'medium' | 'expanded';

export const MEDIUM_QUERY = '(min-width: 37.5rem)';
export const EXPANDED_QUERY = '(min-width: 64rem)';

function hasMatchMedia(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

function subscribe(onChange: () => void): () => void {
  if (!hasMatchMedia()) return () => undefined;
  const lists = [window.matchMedia(MEDIUM_QUERY), window.matchMedia(EXPANDED_QUERY)];
  for (const list of lists) list.addEventListener('change', onChange);
  return () => {
    for (const list of lists) list.removeEventListener('change', onChange);
  };
}

export function getLayoutClass(): LayoutClass {
  if (!hasMatchMedia()) return 'compact';
  if (window.matchMedia(EXPANDED_QUERY).matches) return 'expanded';
  if (window.matchMedia(MEDIUM_QUERY).matches) return 'medium';
  return 'compact';
}

const getServerSnapshot = (): LayoutClass => 'compact';

/** Current 9.5 layout class; re-renders when the viewport crosses a breakpoint. */
export function useLayout(): LayoutClass {
  return useSyncExternalStore(subscribe, getLayoutClass, getServerSnapshot);
}
