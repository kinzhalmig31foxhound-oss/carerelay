import { strings } from '../../strings';

/** Suspense fallback for lazily loaded screens. Reserves space to avoid layout shift. */
export function Loading() {
  return (
    <p role="status" className="min-h-24 text-small text-ink2">
      {strings.loading}
    </p>
  );
}
