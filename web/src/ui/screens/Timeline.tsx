import { useCallback, useId } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { PanelRight, X } from 'lucide-react';
import { useSession } from '../../app/session-context';
import { strings } from '../../strings';
import { Banner, EmptyState, EntrySkeleton } from '../components';
import { Screen } from '../components/Screen';
import { useLayout } from '../hooks/useLayout';
import { EntryDetail } from './entries/EntryDetail';
import { EntryNotices, EntrySheets } from './entries/EntrySheets';
import { useTimelineSnapshot } from './entries/timeline-store';
import { useEntryHost } from './entries/useEntryHost';
import { useNow } from './entries/time';
import TimelineList from './TimelineList';

const t = strings.app.timeline;

/**
 * Expanded right pane (10.4): the entry chosen in the left-pane list (?entry=<id>), inline.
 * The entry comes from what the list has loaded, including earlier pages.
 */
function DetailPane() {
  const headingId = useId();
  const { activeCircleId, members } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const snapshot = useTimelineSnapshot();
  const now = useNow();
  const onDeleted = useCallback(() => {
    void navigate('/timeline', { replace: true });
  }, [navigate]);
  const host = useEntryHost({ onDeleted });

  const id = params.get('entry');
  const entries = snapshot && snapshot.cid === activeCircleId ? snapshot.entries : [];
  const entry = id ? entries.find((e) => e.id === id) : undefined;

  let body;
  if (!id) {
    body = <EmptyState title={strings.screens.timeline.detailPlaceholder} icon={PanelRight} />;
  } else if (!entry) {
    body =
      !snapshot || snapshot.loading ? (
        <EntrySkeleton label={t.loading} />
      ) : (
        <Banner
          tone="info"
          action={
            <Link
              to="/timeline"
              className="inline-flex min-h-11 items-center gap-2 rounded-button px-3 font-bold text-primary hover:bg-primary-soft"
            >
              <X size={18} aria-hidden="true" />
              {t.backToList}
            </Link>
          }
        >
          {t.notFound}
        </Banner>
      );
  } else {
    body = (
      <section aria-labelledby={headingId} className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id={headingId} className="text-section font-bold text-ink">
            {t.detailTitle}
          </h2>
          <Link
            to="/timeline"
            aria-label={t.backToList}
            className="cr-touch inline-flex items-center justify-center rounded-chip text-ink2 hover:bg-surface2 hover:text-ink"
          >
            <X size={22} aria-hidden="true" />
          </Link>
        </div>
        <EntryDetail key={entry.id} entry={entry} members={members} host={host} now={now} />
      </section>
    );
  }

  return (
    <>
      <EntryNotices host={host} />
      {body}
      <EntrySheets host={host} entries={entries} members={members} now={now} />
    </>
  );
}

/**
 * Timeline route. In the expanded layout the list already lives in the AppShell's left pane, so
 * this route is the detail pane; it stays in view while the list scrolls (9.5 / 10.4).
 */
export default function TimelineScreen() {
  const layout = useLayout();
  const s = strings.screens.timeline;
  if (layout !== 'expanded') {
    return (
      <Screen title={s.title}>
        <TimelineList />
      </Screen>
    );
  }
  return (
    <div className="sticky top-[calc(env(safe-area-inset-top)+4.5rem)] -mx-2 -mt-2 max-h-[calc(100dvh-env(safe-area-inset-top)-5.5rem)] overflow-y-auto overscroll-contain px-2 pt-2 pb-2">
      <Screen title={s.title}>
        <DetailPane />
      </Screen>
    </div>
  );
}
