import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRightLeft, CalendarRange, ChevronRight, History, Lightbulb } from 'lucide-react';
import { detectRedFlags } from '../../ai/redflags';
import { saveNote } from '../../app/actions';
import { clearSavedDraft, loadDraft, storeDraft } from '../../app/draft-store';
import { useKeepOriginal } from '../../app/prefs';
import { useSession } from '../../app/session-context';
import { toDataError } from '../../data/errors';
import { useEntries, useHandoffs } from '../../data/hooks';
import type { RouteStage } from '../../model';
import { strings } from '../../strings';
import {
  Avatar,
  Banner,
  Composer,
  Disclaimer,
  EmptyState,
  EntrySkeleton,
  RedFlagBanner,
} from '../components';
import { Screen } from '../components/Screen';
import { EntryList } from './entries/EntryList';
import { EntryNotices, EntrySheets } from './entries/EntrySheets';
import { isSameLocalDay, timeAgo, useNow } from './entries/time';
import { useAiMode } from './entries/useAiMode';
import { useEntryHost } from './entries/useEntryHost';

const t = strings.app.log;

/** 10.2: the "Today" list shows the 5 latest notes from today. */
const TODAY_LIMIT = 5;

const quickAction =
  'cr-glass group inline-flex min-h-14 w-full items-center gap-3 px-4 py-3 text-body font-bold text-ink transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.99] [&>svg]:text-primary';

interface RedFlagState {
  matched: string[];
  key: number;
}

/** Log (home, 10.2, F1, F7): quick note composer, today's notes, last handoff, quick actions. */
export default function LogScreen() {
  const todayId = useId();
  const session = useSession();
  const { ctx, activeCircleId, circle, members, settings, sentTexts, routerContext } = session;
  const ready = ctx !== null && activeCircleId !== null && circle !== null;
  const entries = useEntries(ready ? ctx : null, ready ? activeCircleId : null);
  const handoffs = useHandoffs(ready ? ctx : null, ready ? activeCircleId : null);
  const keepOriginal = useKeepOriginal();
  const aiMode = useAiMode(settings.mode);
  const now = useNow();
  const host = useEntryHost();

  const [draft, setDraftState] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<RouteStage | null>(null);
  const [redFlag, setRedFlag] = useState<RedFlagState | null>(null);
  const [plainNote, setPlainNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const composerRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // M5: bring back a note that was typed but not saved (reload, closed tab) for this circle.
  // Adjusting state while rendering when the circle changes (React: "storing information from
  // previous renders"), not in an effect.
  const [draftCircle, setDraftCircle] = useState<string | null>(null);
  if (activeCircleId !== draftCircle) {
    setDraftCircle(activeCircleId);
    setDraftState(activeCircleId ? loadDraft(activeCircleId) : '');
  }

  function setDraft(text: string) {
    setDraftState(text);
    if (activeCircleId) storeDraft(activeCircleId, text);
  }

  /** F1. Rejects (so the Composer keeps the text) only when the note could not be written at all. */
  async function handleSave(note: string, occurredAt: Date): Promise<void> {
    setError(null);
    setPlainNote(false);
    setAnnouncement('');
    // M2: the emergency check is a fixed phrase list on the raw note, so the banner shows at once,
    // before any AI or consent sheet (on-device AI can take a minute).
    const early = detectRedFlags(note);
    setRedFlag(early.redFlag ? { matched: early.matched, key: Date.now() } : null);
    const routerCtx = ready
      ? routerContext((next) => {
          if (alive.current) setStage(next);
        })
      : null;
    if (!ctx || !activeCircleId || !routerCtx) {
      setError(t.notReady);
      throw new Error('circle not ready');
    }
    setBusy(true);
    setStage(null);
    try {
      const { structured, write } = await saveNote(
        ctx,
        activeCircleId,
        note,
        occurredAt,
        routerCtx,
        {
          keepOriginal,
          sentTexts,
        },
      );
      clearSavedDraft(activeCircleId, note);
      if (!alive.current) return;
      // The model can still flag an urgent symptom that no fixed phrase matched.
      if (structured.redFlag.redFlag && !early.redFlag) {
        setRedFlag({ matched: structured.redFlag.matched, key: Date.now() });
      }
      setPlainNote(structured.route.source === 'none');
      setAnnouncement(t.saved);
      void write.synced.then((refused) => {
        if (refused && alive.current) setError(t.syncFailed(refused.message));
      });
    } catch (e) {
      if (alive.current) setError(t.saveFailed(toDataError(e).message));
      throw e;
    } finally {
      if (alive.current) {
        setBusy(false);
        setStage(null);
      }
    }
  }

  function applyExample(text: string) {
    setDraft(text);
    requestAnimationFrame(() => composerRef.current?.querySelector('textarea')?.focus());
  }

  const lastHandoff = handoffs.data[0];
  const lastHandoffAt = lastHandoff ? (lastHandoff.createdAt ?? lastHandoff.toTime) : null;
  const lastHandoffBy = lastHandoff
    ? (members.find((m) => m.uid === lastHandoff.authorUid)?.displayName ?? null)
    : null;

  const today = entries.data.filter((e) => isSameLocalDay(e.occurredAt, now));
  const todayShown = today.slice(0, TODAY_LIMIT);
  const listLoading = !ready || entries.loading;

  let todayBody;
  if (listLoading) {
    todayBody = <EntrySkeleton label={strings.app.timeline.loading} />;
  } else if (todayShown.length > 0) {
    todayBody = <EntryList entries={todayShown} members={members} host={host} highlightFirst />;
  } else if (!busy) {
    todayBody = (
      <EmptyState
        title={entries.data.length === 0 ? t.emptyTitle : t.emptyTodayTitle}
        body={t.examplesIntro}
        icon={Lightbulb}
        headingLevel={3}
      >
        {t.examples.map((example) => (
          <button
            key={example}
            type="button"
            aria-label={t.exampleLabel(example)}
            disabled={!ready}
            onClick={() => {
              applyExample(example);
            }}
            className="inline-flex min-h-11 max-w-full items-center rounded-chip bg-surface2 px-4 py-2 text-left text-small text-ink transition-colors hover:bg-primary-soft disabled:opacity-40"
          >
            {example}
          </button>
        ))}
      </EmptyState>
    );
  }

  return (
    <Screen title={strings.screens.log.title}>
      {circle && (
        <div className="cr-glass flex items-center gap-4 p-2.5 pr-4">
          <img
            src="/photos/hands-600.webp"
            alt=""
            width={600}
            height={600}
            decoding="async"
            className="size-16 shrink-0 rounded-[18px] object-cover"
          />
          <p className="flex min-w-0 flex-col">
            <span className="text-small text-ink2">{t.caringFor}</span>
            <span className="truncate font-display text-[1.75rem] leading-tight text-ink">
              {circle.recipientAlias}
            </span>
          </p>
          <span className="ml-auto flex shrink-0 -space-x-2" aria-hidden="true">
            {members.slice(0, 4).map((m) => (
              <Avatar
                key={m.uid}
                uid={m.uid}
                name={m.displayName}
                className="ring-2 ring-surface"
              />
            ))}
          </span>
        </div>
      )}
      {redFlag && (
        <RedFlagBanner
          key={redFlag.key}
          matched={redFlag.matched}
          onDismiss={() => {
            setRedFlag(null);
          }}
        />
      )}

      {lastHandoffAt && (
        <Link
          to="/handoff"
          className="-my-1 inline-flex min-h-11 items-center gap-2 self-start rounded-button pr-2 text-small font-semibold text-primary underline-offset-4 hover:underline"
        >
          <History size={18} aria-hidden="true" className="shrink-0" />
          <span>{t.lastHandoff(timeAgo(lastHandoffAt, now), lastHandoffBy)}</span>
          <ChevronRight size={16} aria-hidden="true" className="shrink-0" />
        </Link>
      )}

      {!ready && !session.startError && (
        <p role="status" className="text-small text-ink2">
          {t.preparing}
        </p>
      )}
      {session.startError && <Banner tone="danger">{session.startError.message}</Banner>}

      <div ref={composerRef}>
        <Composer
          onSave={handleSave}
          busy={busy}
          stage={stage}
          disabled={!ready}
          aiMode={aiMode}
          value={draft}
          onChange={setDraft}
        />
      </div>

      {plainNote && (
        <Banner
          tone="info"
          onDismiss={() => {
            setPlainNote(false);
          }}
        >
          {t.plainNote}
        </Banner>
      )}
      {error && (
        <Banner
          tone="danger"
          onDismiss={() => {
            setError(null);
          }}
        >
          {error}
        </Banner>
      )}
      <p className="sr-only" role="status">
        {announcement}
      </p>

      <section aria-labelledby={todayId} className="mt-2 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2 id={todayId} className="text-section font-bold text-ink">
            {t.todayHeading}
          </h2>
          {entries.data.length > 0 && (
            <Link
              to="/timeline"
              className="-mr-2 inline-flex min-h-11 items-center gap-1 rounded-button px-2 text-small font-semibold text-primary hover:bg-primary-soft"
            >
              {t.seeAll}
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
        <EntryNotices host={host} />
        {entries.error && <Banner tone="danger">{entries.error.message}</Banner>}
        {busy && <EntrySkeleton />}
        {todayBody}
      </section>

      <nav aria-label={t.quickActions}>
        <ul className="grid grid-cols-1 gap-3 min-[25rem]:grid-cols-2">
          <li>
            <Link to="/handoff" className={quickAction}>
              <ArrowRightLeft size={20} aria-hidden="true" className="shrink-0" />
              {t.makeHandoff}
            </Link>
          </li>
          <li>
            <Link to="/digest" className={quickAction}>
              <CalendarRange size={20} aria-hidden="true" className="shrink-0" />
              {t.weeklyDigest}
            </Link>
          </li>
        </ul>
      </nav>

      <Disclaimer className="mt-2" />

      <EntrySheets host={host} entries={entries.data} members={members} now={now} />
    </Screen>
  );
}
