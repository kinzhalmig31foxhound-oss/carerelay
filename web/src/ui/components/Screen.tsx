import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { strings } from '../../strings';

interface ScreenProps {
  title: string;
  children?: ReactNode;
}

/**
 * Common screen frame: one <h1>, document title, and focus moved to the heading after
 * client-side navigation to another page (not on first page load, whose location key is
 * "default", and not when only the query or hash changes, e.g. choosing a note with ?entry=).
 */
export function Screen({ title, children }: ScreenProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { key, pathname } = useLocation();
  const firstKey = useRef(key);

  useEffect(() => {
    document.title = `${title} · ${strings.appName}`;
  }, [title]);

  useEffect(() => {
    if (firstKey.current !== 'default') headingRef.current?.focus({ preventScroll: false });
  }, [pathname]);

  return (
    <section aria-labelledby={headingId} className="screen-enter flex flex-col gap-4">
      <h1
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        className="text-title font-bold text-ink focus-visible:outline-offset-4"
      >
        {title}
      </h1>
      {children}
    </section>
  );
}
