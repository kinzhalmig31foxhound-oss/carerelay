import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router';
import { routes } from './routes';
import { Loading } from './ui/components/Loading';

// Created once, outside the React tree (React Router docs: data routers must not live in state).
const router = createBrowserRouter(routes);

// The session (Firebase Auth + Firestore) is code-split so the first paint needs only React.
const SessionRoot = lazy(() => import('./app/SessionRoot'));

export function App() {
  return (
    <Suspense fallback={<Loading />}>
      <SessionRoot router={router} />
    </Suspense>
  );
}
