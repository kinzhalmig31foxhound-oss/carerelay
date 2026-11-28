import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowRightLeft,
  Check,
  Coffee,
  LoaderCircle,
  RefreshCw,
  Share2,
  Users,
} from 'lucide-react';
import { Screen } from '../components/Screen';
import { PhotoBanner } from '../components/PhotoBanner';
import { Banner, Disclaimer } from '../components/Banner';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { PrivacySheet } from '../components/PrivacySheet';
import { SourceChip } from '../components/SourceChip';
import { strings } from '../../strings';
import { useSession } from '../../app/session-context';
import { createHandoff } from '../../app/actions';
import { useHandoffs } from '../../data/hooks';
import { toDataError } from '../../data/errors';
import type { DataCtx } from '../../data/ctx';
import {
  HANDOFF_WINDOWS,
  handoffWindow,
  listEntriesBetween,
  type HandoffWindowChoice,
  type TimeWindow,
} from '../../data/range';
import type { Handoff, RouteSource, RouteStage } from '../../model';
import { CopyButton } from './handoff/CopyButton';
import { HandoffText } from './handoff/HandoffText';
import { HistoryItem } from './handoff/HistoryItem';
import { Segmented } from './handoff/Segmented';
import { formatWhen } from './handoff/format';
import { authorNames, formatNames, memberFor } from './handoff/people';
import { shareText } from './handoff/share';
import { useFlash } from './handoff/useFlash';
import { useWindowEntries } from './handoff/useWindowEntries';

const s = strings.app.handoff;

const WINDOW_OPTIONS = HANDOFF_WINDOWS.map((value) => ({ value, label: s.windows[value] }));

interface Output {
  /** Saved handoff id (null for the empty window: nothing saved). */
  id: string | null;
  text: string;
  source: RouteSource;
  modelVersion: string;
  empty: boolean;
  window: TimeWindow;
}

interface PrivacyTarget {
  source: RouteSource;
  modelVersion: string;
  sentText: string | undefined;
}

/** 10.5 Handoff (F3): window selector, count line, Make handoff, output card, history. */
export default function HandoffScreen() {
  const { ctx, activeCircleId, circle, startError } = useSession();
  const ready = ctx !== null && activeCircleId !== null && circle !== null;
  return (
    <Screen title={strings.screens.handoff.title}>
      <PhotoBanner src="/photos/caregiver-1200.webp" position="object-[50%_35%]">
        {s.intro}
      </PhotoBanner>
      {startError ? (
        <Banner tone="warning">{startError.message}</Banner>
      ) : ready ? (
        <HandoffPanel key={activeCircleId} ctx={ctx} cid={activeCircleId} />
      ) : (
        <p role="status" className="min-h-24 text-small text-ink2">
          {s.starting}
        </p>
      )}
    </Screen>
  );
}

function HandoffPanel({ ctx, cid }: { ctx: DataCtx; cid: string }) {
  const { members, routerContext, sentTexts } = useSession();
  const navigate = useNavigate();
  const handoffs = useHandoffs(ctx, cid);
  const lastMs = handoffs.data[0]?.toTime.getTime() ?? null;
  const [choice, setChoice] = useState<HandoffWindowChoice>('since');
  const windowFor = useCallback(
    (now: Date) => handoffWindow(choice, lastMs === null ? null : new Date(lastMs), now),
    [choice, lastMs],
  );
  const range = useWindowEntries(
    ctx,
    cid,
    handoffs.loading ? null : `${String(choice)}|${String(lastMs)}`,
    windowFor,
  );
  const [mountNow] = useState(() => new Date());
  const now = range.window?.to ?? mountNow;

  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<RouteStage | null>(null);
  const [done, setDone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Output | null>(null);
  const [saveError, setSaveError] = useState<{ id: string; message: string } | null>(null);
  const [privacy, setPrivacy] = useState<PrivacyTarget | null>(null);
  const outputHeading = useRef<HTMLHeadingElement>(null);
  const focusOutput = useRef(false);
  const ids = { controls: useId(), output: useId(), history: useId() };

  // Move focus to the new output so keyboard and screen reader users land on it.
  useEffect(() => {
    if (output && focusOutput.current) {
      focusOutput.current = false;
      outputHeading.current?.focus();
    }
  }, [output]);

  const names = useMemo(
    () =>
      formatNames(
        authorNames(range.entries, members).map((a) => a.name),
        s.others,
      ),
    [range.entries, members],
  );

  function windowNote(): string {
    if (choice !== 'since')
      return range.window ? s.fromUntilNow(formatWhen(range.window.from, now)) : '';
    if (lastMs === null) return s.sinceNone;
    if (range.window && range.window.from.getTime() > lastMs) return s.sinceCapped;
    return s.sinceAt(formatWhen(new Date(lastMs), now));
  }

  async function make(fixedFrom?: Date) {
    const routerCtx = routerContext((st) => {
      setStage(st);
    });
    if (!routerCtx) {
      setError(s.notReady);
      return;
    }
    setBusy(true);
    setStage(null);
    setError(null);
    setDone('');
    try {
      const at = new Date();
      const w: TimeWindow = fixedFrom
        ? { from: fixedFrom, to: at }
        : handoffWindow(choice, lastMs === null ? null : new Date(lastMs), at);
      const entries = await listEntriesBetween(ctx, cid, w.from, w.to);
      const made =
        entries.length === 0
          ? null
          : await createHandoff(ctx, cid, entries, w, routerCtx, sentTexts);
      focusOutput.current = true;
      if (!made || made.result.empty || !made.write) {
        setOutput({
          id: null,
          text: s.empty,
          source: 'none',
          modelVersion: '',
          empty: true,
          window: w,
        });
        setDone(s.empty);
        return;
      }
      const write = made.write;
      setOutput({
        id: write.id,
        text: made.result.text,
        source: made.result.route.source,
        modelVersion: made.result.route.modelVersion,
        empty: false,
        window: w,
      });
      setDone(s.ready);
      void write.synced.then((err) => {
        if (err) setSaveError({ id: write.id, message: err.message });
      });
    } catch (e) {
      setError(toDataError(e).message);
    } finally {
      setBusy(false);
      setStage(null);
    }
  }

  function openPrivacy(id: string | null, source: RouteSource, modelVersion: string) {
    setPrivacy({ source, modelVersion, sentText: id ? sentTexts.get(id) : undefined });
  }

  const countText =
    handoffs.loading || range.loading
      ? s.counting
      : range.error
        ? ''
        : s.count(range.entries.length, names);

  return (
    <>
      <div
        role="group"
        aria-labelledby={ids.controls}
        className="cr-panel flex flex-col gap-4 medium:p-6"
      >
        <h2 id={ids.controls} className="sr-only">
          {s.make}
        </h2>
        <Segmented
          legend={s.windowLegend}
          options={WINDOW_OPTIONS}
          value={choice}
          onChange={(v) => {
            setChoice(v);
            setDone('');
          }}
          columns="grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))]"
        />
        <div className="flex flex-col gap-1">
          <p className="flex items-start gap-2 text-body font-semibold text-ink" aria-live="polite">
            <Users size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
            <span>{countText}</span>
          </p>
          <p className="pl-7 text-small text-ink2">{windowNote()}</p>
        </div>
        {range.error && <Banner tone="warning">{range.error.message}</Banner>}
        <div className="flex flex-col gap-3 medium:flex-row-reverse medium:items-center medium:justify-between">
          <Button
            icon={ArrowRightLeft}
            loading={busy}
            onClick={() => {
              void make();
            }}
            className="w-full medium:w-auto"
          >
            {s.make}
          </Button>
          <p role="status" className="flex min-h-6 items-center gap-2 text-small text-ink2">
            {busy ? (
              <>
                <LoaderCircle
                  size={18}
                  aria-hidden="true"
                  className="shrink-0 animate-spin motion-reduce:animate-none"
                />
                {stage ? s.stage[stage] : s.gathering}
              </>
            ) : done ? (
              <>
                <Check size={18} aria-hidden="true" className="shrink-0 text-primary" />
                {done}
              </>
            ) : null}
          </p>
        </div>
      </div>

      {error && <Banner tone="warning">{error}</Banner>}

      {output &&
        (output.empty ? (
          <EmptyState icon={Coffee} title={s.empty} body={s.emptyBody} />
        ) : (
          <article
            aria-labelledby={ids.output}
            className="screen-enter flex flex-col gap-4 rounded-card bg-surface p-5 shadow-[var(--shadow-floating)] outline outline-1 outline-line/60 medium:p-7"
          >
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2
                  id={ids.output}
                  ref={outputHeading}
                  tabIndex={-1}
                  className="text-section font-bold text-ink"
                >
                  {s.outputHeading}
                </h2>
                <p className="text-small text-ink2">
                  {s.covers(formatWhen(output.window.from, now), formatWhen(output.window.to, now))}
                </p>
              </div>
              <SourceChip
                source={output.source}
                onClick={() => {
                  openPrivacy(output.id, output.source, output.modelVersion);
                }}
              />
            </header>
            {saveError && saveError.id === output.id && (
              <Banner tone="warning">{s.notSaved(saveError.message)}</Banner>
            )}
            <HandoffText text={output.text} />
            <OutputActions
              text={output.text}
              busy={busy}
              onRegenerate={() => {
                void make(output.window.from);
              }}
            />
            <Disclaimer className="border-t border-line pt-3" />
          </article>
        ))}

      <section aria-labelledby={ids.history} className="flex flex-col gap-3">
        <h2 id={ids.history} className="text-section font-bold text-ink">
          {s.historyHeading}
        </h2>
        {handoffs.error && <Banner tone="warning">{handoffs.error.message}</Banner>}
        {handoffs.loading ? (
          <p role="status" className="text-small text-ink2">
            {strings.loading}
          </p>
        ) : handoffs.data.length === 0 ? (
          <p className="text-body text-ink2">{s.historyEmpty}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {handoffs.data.map((h) => (
              <HandoffHistoryItem
                key={h.id}
                handoff={h}
                now={now}
                onSource={() => {
                  openPrivacy(h.id, h.source, h.modelVersion);
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <PrivacySheet
        open={privacy !== null}
        source={privacy?.source ?? 'none'}
        sentText={privacy?.sentText}
        modelVersion={privacy?.modelVersion ?? ''}
        onClose={() => {
          setPrivacy(null);
        }}
        onOpenLedger={() => {
          setPrivacy(null);
          void navigate('/more#ledger');
        }}
      />
    </>
  );
}

/** Share (OS share sheet, else copy), Copy, Regenerate. */
function OutputActions({
  text,
  busy,
  onRegenerate,
}: {
  text: string;
  busy: boolean;
  onRegenerate: () => void;
}) {
  const [shared, flash] = useFlash<'copied'>();
  const [failed, setFailed] = useState(false);
  async function share() {
    const outcome = await shareText(text);
    setFailed(outcome === 'failed');
    flash(outcome === 'copied' ? 'copied' : null);
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2 medium:flex medium:flex-wrap">
        <Button
          icon={shared ? Check : Share2}
          onClick={() => {
            void share();
          }}
        >
          {shared ? strings.common.copied : strings.common.share}
        </Button>
        <CopyButton text={text} label={strings.common.copy} failText={s.copyFailed} />
        <Button
          variant="ghost"
          icon={RefreshCw}
          loading={busy}
          onClick={onRegenerate}
          className="col-span-2 medium:col-span-1"
        >
          {s.regenerate}
        </Button>
      </div>
      <span role="status" className="sr-only">
        {shared ? strings.common.copied : ''}
      </span>
      {failed && <p className="text-small text-ink">{s.copyFailed}</p>}
    </div>
  );
}

function HandoffHistoryItem({
  handoff,
  now,
  onSource,
}: {
  handoff: Handoff;
  now: Date;
  onSource: () => void;
}) {
  const { members } = useSession();
  const author = memberFor(members, handoff.authorUid);
  const name = author?.displayName || s.formerMember;
  const when = handoff.createdAt ?? handoff.toTime;
  return (
    <HistoryItem
      title={formatWhen(when, now)}
      subtitle={s.by(name)}
      authorUid={handoff.authorUid}
      authorName={name}
      authorIsOwner={author?.role === 'owner'}
      source={handoff.source}
      onSource={onSource}
    >
      <div className="flex flex-col gap-4">
        <p className="text-small text-ink2">
          {s.covers(formatWhen(handoff.fromTime, now), formatWhen(handoff.toTime, now))}
        </p>
        <HandoffText text={handoff.text} level={4} />
        <CopyButton
          text={handoff.text}
          label={strings.common.copy}
          failText={s.copyFailed}
          className="medium:self-start"
        />
      </div>
    </HistoryItem>
  );
}
