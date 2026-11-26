import { act, render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { routes } from '../routes';

/** Renders the real route table at `path` inside a memory router. */
export async function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  // act() flushes the async lazy-route resolution before assertions run.
  const result = await act(() => Promise.resolve(render(<RouterProvider router={router} />)));
  return { router, ...result };
}
