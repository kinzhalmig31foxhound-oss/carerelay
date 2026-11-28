import type { ReactNode } from 'react';
import { cx } from './cx';

export interface PhotoBannerProps {
  /** A photo from /public/photos (decorative, credited in docs/CREDITS.md). */
  src: string;
  /** The screen's intro sentence, set in white on a navy fade at the bottom of the photo. */
  children: ReactNode;
  /** object-position utility, e.g. "object-[50%_30%]". */
  position?: string;
  className?: string;
}

/**
 * Screen intro on a photo (welcome-site look inside the app). The text sits on a navy gradient
 * that keeps white text readable over any part of the photo; the photo itself is decorative.
 */
export function PhotoBanner({ src, children, position, className }: PhotoBannerProps) {
  return (
    <div
      className={cx(
        'relative isolate flex min-h-44 items-end overflow-hidden rounded-[28px] p-5 shadow-[var(--shadow-floating)] medium:min-h-52 medium:p-7',
        className,
      )}
    >
      <img
        src={src}
        alt=""
        decoding="async"
        className={cx('absolute inset-0 -z-20 h-full w-full object-cover', position)}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(15,30,58,0.05)_10%,rgba(15,30,58,0.82)_100%)]"
      />
      <p className="max-w-[34rem] text-[1.0625rem] leading-snug font-semibold text-white">
        {children}
      </p>
    </div>
  );
}
