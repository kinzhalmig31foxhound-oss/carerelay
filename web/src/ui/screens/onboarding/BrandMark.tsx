import { strings } from '../../../strings';

/** App mark + name for the full-screen pages (same shape as public/favicon.svg, token colours). */
export function BrandMark() {
  return (
    <span className="inline-flex items-center gap-2 text-section font-bold text-ink">
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" focusable="false">
        <rect width="32" height="32" rx="9" className="fill-primary" />
        <path
          d="M16 24s-7-4.4-7-9.2A3.8 3.8 0 0 1 16 12a3.8 3.8 0 0 1 7 2.8C23 19.6 16 24 16 24z"
          className="fill-on-primary"
        />
        <circle cx="24.5" cy="8" r="3" className="fill-highlight" />
      </svg>
      <span>{strings.appName}</span>
    </span>
  );
}
