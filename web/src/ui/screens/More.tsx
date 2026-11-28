import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { Screen } from '../components/Screen';
import { PhotoBanner } from '../components/PhotoBanner';
import { strings } from '../../strings';
import { AboutSection } from './more/AboutSection';
import { CircleSection } from './more/CircleSection';
import { isSectionId, SECTION_IDS } from './more/helpers';
import { LedgerSection } from './more/LedgerSection';
import { OnDeviceSection } from './more/OnDeviceSection';
import { PrivacySection } from './more/PrivacySection';

const s = strings.app.more;

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * /more#ledger (and the other anchors): scroll to the section and move focus to its heading.
 * Runs after <Screen>'s own focus effect (child effects run first), so the section wins.
 */
function useSectionAnchor() {
  const { hash, key } = useLocation();
  useEffect(() => {
    const id = decodeURIComponent(hash.replace(/^#/, ''));
    if (!isSectionId(id)) return;
    const section = document.getElementById(id);
    if (!section) return;
    section.scrollIntoView({
      block: 'start',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
    const heading = section.querySelector('h2');
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }, [hash, key]);
}

/** MASTER_GUIDE 10.8 More: circle, AI privacy, on-device AI, Privacy Ledger, about. */
export default function MoreScreen() {
  useSectionAnchor();
  return (
    <Screen title={strings.screens.more.title}>
      <PhotoBanner src="/photos/grandpa-800.webp" position="object-[50%_25%]">
        {s.intro}
      </PhotoBanner>

      <nav aria-label={s.onThisPage}>
        <ul className="flex flex-wrap gap-2">
          {SECTION_IDS.map((id) => (
            <li key={id}>
              <Link
                to={{ hash: `#${id}` }}
                className="inline-flex min-h-11 items-center rounded-chip bg-surface2 px-4 text-small font-semibold text-ink transition-colors hover:bg-primary-soft hover:text-primary"
              >
                {s.sections[id]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-col gap-6">
        <CircleSection />
        <PrivacySection />
        <OnDeviceSection />
        <LedgerSection />
        <AboutSection />
      </div>
    </Screen>
  );
}
