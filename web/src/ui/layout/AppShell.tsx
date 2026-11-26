import { lazy, Suspense } from 'react';
import { NavLink, Outlet } from 'react-router';
import { ChevronDown } from 'lucide-react';
import { strings } from '../../strings';
import { useLayout, type LayoutClass } from '../hooks/useLayout';
import { NAV_ITEMS } from './nav';
import { Loading } from '../components/Loading';

// Timeline list pane is only needed in the expanded layout; keep it out of the initial bundle.
const TimelineList = lazy(() => import('../screens/TimelineList'));

function navLinkClass(layout: 'tabs' | 'rail') {
  return ({ isActive }: { isActive: boolean }) =>
    [
      'cr-nav-link',
      layout === 'tabs' ? 'cr-nav-link--tab' : 'cr-nav-link--rail',
      isActive ? 'text-primary' : 'text-ink2 hover:text-ink',
    ].join(' ');
}

function NavItems({ variant }: { variant: 'tabs' | 'rail' }) {
  return (
    <ul className={variant === 'tabs' ? 'cr-tabbar-list' : 'cr-rail-list'}>
      {NAV_ITEMS.map(({ to, label, Icon, end }) => (
        <li key={to} className={variant === 'tabs' ? 'flex-1' : undefined}>
          <NavLink to={to} end={end ?? false} className={navLinkClass(variant)}>
            {({ isActive }) => (
              <>
                <span
                  className={`cr-nav-indicator ${isActive ? 'bg-primary-soft' : ''}`}
                  aria-hidden="true"
                >
                  <Icon size={22} strokeWidth={isActive ? 2.4 : 2} />
                </span>
                <span className="text-chip font-semibold">{label}</span>
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function Header() {
  return (
    <header className="cr-header bg-bg border-b border-line">
      <button
        type="button"
        className="cr-touch inline-flex items-center gap-1 rounded-button px-2 text-section font-bold text-ink"
        aria-label={`${strings.shell.noCircle}, ${strings.shell.circleSwitcher.toLowerCase()}`}
      >
        <span>{strings.shell.noCircle}</span>
        <ChevronDown size={20} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="cr-touch inline-flex items-center justify-center rounded-chip bg-surface2 font-bold text-ink"
        aria-label={strings.shell.account}
      >
        <span aria-hidden="true">{strings.shell.accountInitialFallback}</span>
      </button>
    </header>
  );
}

function Content({ layout }: { layout: LayoutClass }) {
  if (layout === 'expanded') {
    return (
      <div className="cr-panes">
        <section aria-label={strings.shell.listPaneLabel} className="cr-pane-list">
          <Suspense fallback={<Loading />}>
            <TimelineList />
          </Suspense>
        </section>
        <div className="cr-pane-detail">
          <Outlet />
        </div>
      </div>
    );
  }
  return (
    <div className="cr-content">
      <Outlet />
    </div>
  );
}

/**
 * App shell with the MASTER_GUIDE 9.5 responsive navigation:
 *  - compact  (< 600px):    header + content + bottom tab bar (64px + safe-area inset)
 *  - medium   (600-1023px): 80px left navigation rail, content max-width 720 centred
 *  - expanded (>= 1024px):  rail + two panes (Timeline list 360-440px | detail pane), content max 1240
 */
export function AppShell() {
  const layout = useLayout();
  const isCompact = layout === 'compact';

  return (
    <div className="cr-shell" data-layout={layout}>
      <a href="#main" className="cr-skip-link">
        {strings.shell.skipToContent}
      </a>

      {!isCompact && (
        <nav
          aria-label={strings.shell.primaryNav}
          className="cr-rail bg-surface border-r border-line"
        >
          <NavItems variant="rail" />
        </nav>
      )}

      <div className="cr-column">
        <Header />
        <main id="main" tabIndex={-1} className="cr-main">
          <Content layout={layout} />
        </main>
      </div>

      {isCompact && (
        <nav
          aria-label={strings.shell.primaryNav}
          className="cr-tabbar bg-surface border-t border-line"
        >
          <NavItems variant="tabs" />
        </nav>
      )}
    </div>
  );
}
