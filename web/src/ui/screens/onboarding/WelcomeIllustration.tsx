/**
 * 10.1 welcome illustration: phone, laptop and phone joined by dotted lines to a heart.
 * Flat, two colours (primary outlines, accent heart) from the theme tokens, so it follows dark mode.
 * Decorative only: hidden from assistive technology.
 */
export function WelcomeIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 196"
      aria-hidden="true"
      focusable="false"
      data-testid="welcome-illustration"
      className={className}
    >
      <g
        className="stroke-primary"
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* dotted links from each device to the heart */}
        <path d="M54 88 C 58 62, 92 50, 124 48" strokeDasharray="0 10" />
        <path d="M160 104 V 84" strokeDasharray="0 10" />
        <path d="M266 88 C 262 62, 228 50, 196 48" strokeDasharray="0 10" />

        {/* left phone */}
        <rect x="28" y="96" width="52" height="88" rx="10" />
        <path d="M47 107 H61" />
        <path d="M40 127 H68 M40 140 H62 M40 153 H66" strokeWidth={3} />

        {/* laptop */}
        <rect x="114" y="112" width="92" height="58" rx="6" />
        <path d="M130 130 H190 M130 143 H178 M130 156 H184" strokeWidth={3} />
        <path d="M98 180 H222" strokeWidth={6} />

        {/* right phone */}
        <rect x="240" y="96" width="52" height="88" rx="10" />
        <path d="M259 107 H273" />
        <path d="M252 127 H280 M252 140 H274 M252 153 H278" strokeWidth={3} />
      </g>

      {/* heart */}
      <path
        className="fill-accent"
        d="M160 76 C 150 68, 132 56, 132 40 C 132 30, 140 22, 149 22 C 154 22, 158 25, 160 29 C 162 25, 166 22, 171 22 C 180 22, 188 30, 188 40 C 188 56, 170 68, 160 76 Z"
      />
    </svg>
  );
}
