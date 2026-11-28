import type { DataRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { SessionProvider } from './session';
import { ConsentHost } from './ConsentHost';

/**
 * Session + router + consent host. Loaded lazily by App so the Firestore SDK (pulled in by the
 * session's data hooks) stays out of the initial chunk (11.3 performance budget).
 */
export default function SessionRoot({ router }: { router: DataRouter }) {
  return (
    <SessionProvider>
      <RouterProvider router={router} />
      <ConsentHost />
    </SessionProvider>
  );
}
