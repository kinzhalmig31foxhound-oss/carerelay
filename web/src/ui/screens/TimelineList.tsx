import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { ChevronsDown, NotebookPen, SearchX } from 'lucide-react';
import { useSession } from '../../app/session-context';
import { useEntries } from '../../data/hooks';
import { strings } from '../../strings';
import {
  Banner,
  Button,
  DayHeader,
  EmptyState,
  EntrySkeleton,
  FilterChips,
  groupByDay,
  matchesFilter,
  type EntryFilter,
} from '../components';
import { useLayout } from '../hooks/useLayout';
import { EntryList } from './entries/EntryList';
import { EntryNotices, EntrySheets } from './entries/EntrySheets';
import { publishTimeline } from './entries/timeline-store';
import { useEntryHost } from './entries/useEntryHost';
import { useNow } from './entries/time';

const t = strings.app.timeline;

/** Three placeholder cards; only the first is announced. */
function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <EntrySkeleton label={t.loading} />
      <div aria-hidden="true" className="flex flex-col gap-3">
        <EntrySkeleton label="" />
        <EntrySkeleton label="" />
      </div>
    </div>
  );
}

/**
 * Timeline list (10.4, F2): sticky filter chips, day groups, entry cards, "Load earlier" (50 per
 * page, never automatic). Left pane in the expanded layout, the Timeline screen body otherwise.
 */
export default function TimelineList() {
  const uid = useId();
  const session = useSession();
  const { ctx, activeCircleId, circle, members, startError } = session;
  const ready = ctx !== null && activeCircleId !== null && circle !== null;
  const entries = useEntries(ready ? ctx : null, ready ? activeCircleId : null);
  const host = useEntryHost();
  const now = useNow();
  const layout = useLayout();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<EntryFilter>('all');
  const [loadStatus, setLoadStatus] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [reachedStart, setReachedStart] = useState(false);
  const endRef = useRef<HTMLParagraphElement>(null);

  const loading = !ready || entries.loading;

  // Share what is loaded with the expanded detail pane (see timeline-store.ts).
  useEffect(() => {
    publishTimeline(
      activeCircleId ? { cid: activeCircleId, entries: entries.data, loading } : null,
    );
  }, [activeCircleId, entries.data, loading]);
  useEffect(
    () => () => {
      publishTimeline(null);
    },
    [],
  );

  const selectedId = layout === 'expanded' && pathname === '/timeline' ? params.get('entry') : null;
  const visible = entries.data.filter((e) => matchesFilter(e, filter));
  const groups = groupByDay(visible, now);

  async function loadEarlier() {
    setLoadError(false);
    setLoadStatus('');
    try {
      const more = await entries.loadEarlier();
      setLoadStatus(more ? t.loadedEarlier : `${t.loadedEarlier} ${t.allLoaded}`);
      if (!more) {
        setReachedStart(true);
        // The button goes away: keep keyboard focus on the end marker instead of losing it.
        requestAnimationFrame(() => endRef.current?.focus());
      }
    } catch {
      setLoadError(true);
    }
  }

  let body;
  if (startError) {
    body = <Banner tone="danger">{startError.message}</Banner>;
  } else if (loading) {
    body = <ListSkeleton />;
  } else if (entries.data.length === 0) {
    body = entries.error ? null : (
      <EmptyState title={t.emptyTitle} body={t.emptyBody} icon={NotebookPen}>
        <Link
          to="/"
          className="inline-flex min-h-11 items-center justify-center rounded-button bg-primary px-5 font-bold text-on-primary hover:brightness-110"
        >
          {t.goToLog}
        </Link>
      </EmptyState>
    );
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        title={t.noMatchTitle}
        body={entries.hasMore ? t.noMatchMore : undefined}
        icon={SearchX}
      >
        <Button
          variant="secondary"
          onClick={() => {
            setFilter('all');
          }}
        >
          {t.showAll}
        </Button>
      </EmptyState>
    );
  } else {
    body = (
      <div className="flex flex-col gap-5">
        {groups.map((group) => (
          <section
            key={group.key}
            aria-labelledby={`${uid}-${group.key}`}
            className="flex flex-col gap-3"
          >
            <DayHeader
              id={`${uid}-${group.key}`}
              label={group.label}
              count={group.entries.length}
            />
            <EntryList
              entries={group.entries}
              members={members}
              host={host}
              selectedId={selectedId}
            />
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="timeline-list">
      <p className="text-ink2">{strings.screens.timeline.body}</p>

      <div className="sticky top-[calc(env(safe-area-inset-top)+3.8125rem)] z-[2] -mx-4 bg-bg px-4 py-1 medium:-mx-2 medium:px-2">
        <FilterChips value={filter} onChange={setFilter} />
      </div>

      <EntryNotices host={host} />
      {entries.error && <Banner tone="danger">{entries.error.message}</Banner>}

      {body}

      {ready && !entries.loading && entries.hasMore && (
        <div className="flex flex-col items-stretch gap-2 medium:items-center">
          <Button
            variant="secondary"
            icon={ChevronsDown}
            loading={entries.loadingEarlier}
            onClick={() => {
              void loadEarlier();
            }}
          >
            {t.loadEarlier}
          </Button>
        </div>
      )}
      {loadError && <Banner tone="warning">{t.loadFailed}</Banner>}
      {reachedStart && !entries.hasMore && entries.data.length > 0 && (
        <p ref={endRef} tabIndex={-1} className="text-center text-small text-ink2">
          {t.allLoaded}
        </p>
      )}
      <p className="sr-only" role="status">
        {loadStatus}
      </p>

      <EntrySheets host={host} entries={entries.data} members={members} now={now} />
    </div>
  );
}
