import { useEffect, type RefObject } from 'react';

/**
 * Scroll reveal for the welcome page: elements with `.cr-reveal` inside `root` fade and rise in
 * once as they enter the viewport. It only switches on (data-reveal="on") when the browser has
 * IntersectionObserver and the person has not asked for reduced motion, so without it every
 * element is simply visible.
 */
export function useReveal(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    el.setAttribute('data-reveal', 'on');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.setAttribute('data-shown', '');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    el.querySelectorAll('.cr-reveal').forEach((node) => {
      io.observe(node);
    });
    return () => {
      io.disconnect();
      el.removeAttribute('data-reveal');
    };
  }, [root]);
}
