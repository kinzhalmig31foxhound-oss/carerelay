import { act, render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { routes } from '../routes';
import { SessionContext, type Session } from '../app/session-context';
import { fakeSession } from './fakeSession';

/**
 * Renders the real route table at `path` inside a memory router, with a static session
 * (default: signed out, no circle; pass `session` from fakeSession()/fakeCircleSession()).
 */
export async function renderRoute(path: string, options: { session?: Session } = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const session = options.session ?? fakeSession();
  // act() flushes the async lazy-route resolution before assertions run.
  const result = await act(() =>
    Promise.resolve(
      render(
        <SessionContext.Provider value={session}>
          <RouterProvider router={router} />
        </SessionContext.Provider>,
      ),
    ),
  );
  return { router, ...result };
}
