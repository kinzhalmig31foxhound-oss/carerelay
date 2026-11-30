import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { strings } from '../../strings';
import { useLayout, type LayoutClass } from '../hooks/useLayout';
import { NAV_ITEMS } from './nav';
import { Loading } from '../components/Loading';
import { Sheet } from '../components/Sheet';
import { Button } from '../components/Button';
import { DemoBanner, OfflineBanner } from '../components/Banner';
import { useOptionalSession } from '../../app/session-context';
import {
  demoOnly,
  knownVisitor,
  markWelcomeShown,
  welcomeShownThisTab,
} from '../../app/welcome-visit';
import { CircleGone } from './CircleGone';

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
                <span className="cr-nav-indicator" aria-hidden="true">
                  <Icon size={22} strokeWidth={isActive ? 2.4 : 2} />
                </span>
                <span className={`text-chip ${isActive ? 'font-bold' : 'font-semibold'}`}>
                  {label}
                </span>
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function Header() {
  const session = useOptionalSession();
  const navigate = useNavigate();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const circleName = session?.circle?.name || strings.shell.noCircle;
  const initial = (session?.me?.displayName ?? session?.profile?.displayName ?? '')
    .trim()
    .charAt(0);
  const online = session?.online ?? true;
  return (
    <header className="cr-header">
      <button
        type="button"
        className="cr-touch -ml-2 inline-flex min-w-0 items-center gap-1.5 rounded-button px-2 text-section font-bold tracking-[-0.015em] text-ink transition-colors hover:bg-surface2"
        aria-label={`${circleName}, ${strings.shell.circleSwitcher.toLowerCase()}`}
        aria-haspopup="dialog"
        onClick={() => {
          setSwitcherOpen(true);
        }}
      >
        <span className="truncate">{circleName}</span>
        <ChevronDown size={20} aria-hidden="true" className="shrink-0" />
      </button>
      <div className="flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-chip font-semibold ${
            online ? 'text-ink2' : 'bg-neutral-chip text-neutral-chip-text'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-2 w-2 rounded-full ${online ? 'bg-kind-activity shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-kind-activity)_22%,transparent)]' : 'bg-ink2'}`}
          />
          {online ? strings.app.shell.online : strings.app.shell.offline}
        </span>
        <Link
          to="/more"
          className="cr-touch inline-flex items-center justify-center rounded-chip bg-primary font-bold text-on-primary shadow-[var(--shadow-press)]"
          aria-label={strings.shell.account}
        >
          <span aria-hidden="true">
            {initial ? initial.toUpperCase() : strings.shell.accountInitialFallback}
          </span>
        </Link>
      </div>
      <Sheet
        open={switcherOpen}
        onClose={() => {
          setSwitcherOpen(false);
        }}
        title={strings.shell.circleSwitcher}
      >
        <ul className="flex flex-col gap-1">
          {(session?.memberships ?? []).map((m) => {
            const active = m.circleId === session?.activeCircleId;
            return (
              <li key={m.circleId}>
                <button
                  type="button"
                  className="cr-touch flex w-full items-center justify-between gap-2 rounded-button px-3 text-left text-body text-ink hover:bg-surface2"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => {
                    session?.selectCircle(m.circleId);
                    setSwitcherOpen(false);
                  }}
                >
                  <span className="truncate">{m.name}</span>
                  {active && <Check size={20} aria-hidden="true" className="text-primary" />}
                </button>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              className="cr-touch flex w-full items-center gap-2 rounded-button px-3 text-left text-body font-semibold text-primary hover:bg-surface2"
              onClick={() => {
                setSwitcherOpen(false);
                void navigate('/onboarding?add=1');
              }}
            >
              <Plus size={20} aria-hidden="true" />
              {strings.app.shell.addCircle}
            </button>
          </li>
        </ul>
      </Sheet>
    </header>
  );
}

function StartError() {
  return (
    <main id="main" className="cr-standalone flex flex-col gap-4">
      <h1 className="text-title font-bold text-ink">{strings.app.shell.startErrorTitle}</h1>
      <p className="text-body text-ink2">{strings.app.shell.startErrorBody}</p>
      <div>
        <Button
          onClick={() => {
            window.location.reload();
          }}
        >
          {strings.common.tryAgain}
        </Button>
      </div>
    </main>
  );
}

/** Banners under the header: circle deleted, offline, demo data (F2, F5). */
function ShellBanners() {
  const session = useOptionalSession();
  if (!session) return null;
  if (session.online && !session.circle?.demo) return null;
  return (
    <div className="flex flex-col gap-2 px-4 pt-1 medium:px-6 expanded:px-8 [&>*]:text-small [&>*]:py-2.5">
      {!session.online && <OfflineBanner />}
      {session.circle?.demo && <DemoBanner />}
    </div>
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

/** The shell is on screen: this tab is inside the app now, so "/" no longer bounces to welcome. */
function InApp() {
  useEffect(() => {
    markWelcomeShown();
  }, []);
  return null;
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
  const session = useOptionalSession();
  const { pathname } = useLocation();

  // Firebase / anonymous sign-in failed (e.g. offline on the very first visit): say so, offer a retry.
  if (session?.startError) return <StartError />;
  // Signing in or reading the circle list: a calm loading screen instead of an empty shell.
  // A first-time visitor gets the welcome site at once instead (it needs no data; 30 Nov).
  if (session?.booting) {
    if (pathname === '/' && !knownVisitor()) return <Navigate to="/onboarding" replace />;
    return <Loading />;
  }
  // No circle yet (first visit, or the last circle was left/deleted): onboarding first (10.1).
  if (session?.ctx && !session.membershipsLoading && session.memberships.length === 0) {
    return <Navigate to="/onboarding" replace />;
  }
  // Only tried the demo, and opening the link in a new tab: the welcome site first (welcome-visit.ts).
  if (session?.ctx && pathname === '/' && !welcomeShownThisTab()) {
    const onlyDemo = demoOnly(session.memberships, session.circle, session.circleLoading);
    if (onlyDemo === null) return <Loading />;
    if (onlyDemo) return <Navigate to="/onboarding" replace />;
  }
  if (session?.circle?.deleted) return <CircleGone />;

  return (
    <div className="cr-shell" data-layout={layout}>
      <InApp />
      <a href="#main" className="cr-skip-link">
        {strings.shell.skipToContent}
      </a>

      {!isCompact && (
        <nav aria-label={strings.shell.primaryNav} className="cr-rail">
          <NavItems variant="rail" />
        </nav>
      )}

      <div className="cr-column">
        <Header />
        <ShellBanners />
        <main id="main" tabIndex={-1} className="cr-main">
          <Content layout={layout} />
        </main>
      </div>

      {isCompact && (
        <nav aria-label={strings.shell.primaryNav} className="cr-tabbar">
          <NavItems variant="tabs" />
        </nav>
      )}
    </div>
  );
}
