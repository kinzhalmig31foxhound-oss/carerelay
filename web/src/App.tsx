import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { routes } from './routes';
import { SessionProvider } from './app/session';
import { ConsentHost } from './app/ConsentHost';

// Created once, outside the React tree (React Router docs: data routers must not live in state).
const router = createBrowserRouter(routes);

export function App() {
  return (
    <SessionProvider>
      <RouterProvider router={router} />
      <ConsentHost />
    </SessionProvider>
  );
}
