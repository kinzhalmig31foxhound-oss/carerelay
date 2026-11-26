import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { strings } from '../../strings';

interface ScreenProps {
  title: string;
  children?: ReactNode;
}

/**
 * Common screen frame: one <h1>, document title, and focus moved to the heading after
 * client-side navigation (not on first page load, whose location key is "default").
 */
export function Screen({ title, children }: ScreenProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { key } = useLocation();

  useEffect(() => {
    document.title = `${title} · ${strings.appName}`;
  }, [title]);

  useEffect(() => {
    if (key !== 'default') headingRef.current?.focus({ preventScroll: false });
  }, [key]);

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
