import { strings } from '../../strings';

/** Generic route error. Never shows raw error text (it may contain user data). */
export function RouteError() {
  return (
    <main id="main" className="cr-standalone">
      <h1 className="text-title font-bold">{strings.errors.routeTitle}</h1>
      <p className="text-ink2">{strings.errors.routeBody}</p>
    </main>
  );
}
