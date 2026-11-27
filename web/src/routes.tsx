import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';
import { AppShell } from './ui/layout/AppShell';
import { RouteError } from './ui/components/RouteError';
import { Loading } from './ui/components/Loading';

/** true only when the build sets VITE_ENABLE_BENCH=1 (MASTER_GUIDE 11.1, F13). */
export const benchEnabled = import.meta.env.VITE_ENABLE_BENCH === '1';

// Each screen is code-split (11.3 performance budget: initial JS <= 200 KB gzip).
const screen = (load: () => Promise<{ default: ComponentType }>) => async () => {
  const module = await load();
  return { Component: module.default };
};

const shellChildren: RouteObject[] = [
  { index: true, lazy: screen(() => import('./ui/screens/Log')) },
  { path: 'timeline', lazy: screen(() => import('./ui/screens/Timeline')) },
  { path: 'handoff', lazy: screen(() => import('./ui/screens/Handoff')) },
  { path: 'digest', lazy: screen(() => import('./ui/screens/Digest')) },
  { path: 'scan', lazy: screen(() => import('./ui/screens/Scan')) },
  { path: 'more', lazy: screen(() => import('./ui/screens/More')) },
  ...(benchEnabled
    ? [{ path: 'bench', lazy: screen(() => import('./ui/screens/Bench')) } satisfies RouteObject]
    : []),
  { path: '*', lazy: screen(() => import('./ui/screens/NotFound')) },
];

/** Route table (MASTER_GUIDE 11.1). Shared by the browser router and the tests. */
export const routes: RouteObject[] = [
  {
    path: '/onboarding',
    HydrateFallback: Loading,
    lazy: screen(() => import('./ui/screens/Onboarding')),
  },
  {
    path: '/join',
    HydrateFallback: Loading,
    lazy: screen(() => import('./ui/screens/Join')),
  },
  {
    path: '/join/:code',
    HydrateFallback: Loading,
    lazy: screen(() => import('./ui/screens/Join')),
  },
  {
    path: '/',
    Component: AppShell,
    HydrateFallback: Loading,
    ErrorBoundary: RouteError,
    children: shellChildren,
  },
];
