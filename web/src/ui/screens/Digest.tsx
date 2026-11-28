import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { CalendarDays, Check, LoaderCircle, Sparkles, Users } from 'lucide-react';
import { Screen } from '../components/Screen';
import { PhotoBanner } from '../components/PhotoBanner';
import { Banner, Disclaimer } from '../components/Banner';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { PrivacySheet } from '../components/PrivacySheet';
import { SourceChip } from '../components/SourceChip';
import { strings } from '../../strings';
import { useSession } from '../../app/session-context';
import { createDigest } from '../../app/actions';
import { useDigests } from '../../data/hooks';
import { toDataError } from '../../data/errors';
import type { DataCtx } from '../../data/ctx';
import {
  DIGEST_WEEKS,
  digestWindow,
  listEntriesBetween,
  type DigestWeek,
  type TimeWindow,
} from '../../data/range';
import type { Digest, RouteSource, RouteStage } from '../../model';
import { DigestText, PartialBadge } from './handoff/DigestText';
import { HistoryItem } from './handoff/HistoryItem';
import { Segmented } from './handoff/Segmented';
import { formatWhen, weekRange } from './handoff/format';
import { authorNames, formatNames, memberFor } from './handoff/people';
import { useWindowEntries } from './handoff/useWindowEntries';

const s = strings.app.digest;

const WEEK_OPTIONS = DIGEST_WEEKS.map((value) => ({ value, label: s.weeks[value] }));

interface Output {
  id: string;
  weekStart: Date;
  summary: string;
  patterns: string[];
  doctorQuestions: string[];
  partial: boolean;
  source: RouteSource;
  modelVersion: string;
}

interface PrivacyTarget {
  source: RouteSource;
  modelVersion: string;
  sentText: string | undefined;
}

/** 10.6 Weekly digest (F9): week picker, Make digest, output sections, history. */
export default function DigestScreen() {
  const { ctx, activeCircleId, circle, startError } = useSession();
  const ready = ctx !== null && activeCircleId !== null && circle !== null;
  return (
    <Screen title={strings.screens.digest.title}>
      <PhotoBanner src="/photos/doctor-1200.webp" position="object-[50%_30%]">
        {s.intro}
      </PhotoBanner>
      {startError ? (
        <Banner tone="warning">{startError.message}</Banner>
      ) : ready ? (
        <DigestPanel key={activeCircleId} ctx={ctx} cid={activeCircleId} />
      ) : (
        <p role="status" className="min-h-24 text-small text-ink2">
          {s.starting}
        </p>
      )}
    </Screen>
  );
}

function DigestPanel({ ctx, cid }: { ctx: DataCtx; cid: string }) {
  const { members, routerContext, sentTexts, online } = useSession();
  const navigate = useNavigate();
  const digests = useDigests(ctx, cid);
  const [week, setWeek] = useState<DigestWeek>('this');
  const windowFor = useCallback((now: Date) => digestWindow(week, now), [week]);
  const range = useWindowEntries(ctx, cid, week, windowFor);
  const [mountNow] = useState(() => new Date());
  const now = range.window?.to ?? mountNow;

  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<RouteStage | null>(null);
  const [done, setDone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Output | null>(null);
  const [emptyWeek, setEmptyWeek] = useState<TimeWindow | null>(null);
  const [saveError, setSaveError] = useState<{ id: string; message: string } | null>(null);
  const [privacy, setPrivacy] = useState<PrivacyTarget | null>(null);
  const outputHeading = useRef<HTMLHeadingElement>(null);
  const focusOutput = useRef(false);
  const ids = { controls: useId(), output: useId(), history: useId() };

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

  async function make() {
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
      const w = digestWindow(week, new Date());
      const entries = await listEntriesBetween(ctx, cid, w.from, w.to);
      if (entries.length === 0) {
        // F9 with nothing logged: calm message, no AI call, nothing saved.
        setOutput(null);
        setEmptyWeek(w);
        setDone(s.empty);
        return;
      }
      const { result, write } = await createDigest(
        ctx,
        cid,
        entries,
        w.from,
        routerCtx,
        !online,
        sentTexts,
      );
      focusOutput.current = true;
      setEmptyWeek(null);
      setOutput({
        id: write.id,
        weekStart: w.from,
        summary: result.output.summary,
        patterns: result.output.patterns,
        doctorQuestions: result.output.doctorQuestions,
        partial: result.partial,
        source: result.route.source,
        modelVersion: result.route.modelVersion,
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

  function openPrivacy(id: string, source: RouteSource, modelVersion: string) {
    setPrivacy({ source, modelVersion, sentText: sentTexts.get(id) });
  }

  const countText = range.loading
    ? s.counting
    : range.error
      ? ''
      : s.count(range.entries.length, names);
  const [rangeFrom, rangeTo] = range.window
    ? [formatWhen(range.window.from, now), formatWhen(range.window.to, now)]
    : ['', ''];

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
          legend={s.weekLegend}
          options={WEEK_OPTIONS}
          value={week}
          onChange={(v) => {
            setWeek(v);
            setDone('');
          }}
          columns="grid-cols-2"
        />
        <div className="flex flex-col gap-1">
          <p className="flex items-start gap-2 text-body font-semibold text-ink" aria-live="polite">
            <Users size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
            <span>{countText}</span>
          </p>
          <p className="flex items-start gap-2 pl-7 text-small text-ink2">
            {range.window ? s.range(rangeFrom, rangeTo) : ''}
          </p>
        </div>
        {range.error && <Banner tone="warning">{range.error.message}</Banner>}
        <div className="flex flex-col gap-3 medium:flex-row-reverse medium:items-center medium:justify-between">
          <Button
            icon={Sparkles}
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

      {emptyWeek && !output && (
        <EmptyState icon={CalendarDays} title={s.empty} body={s.emptyBody} />
      )}

      {output && (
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
              <p className="text-small text-ink2">{s.weekOf(...weekRange(output.weekStart))}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {output.partial && <PartialBadge />}
              <SourceChip
                source={output.source}
                onClick={() => {
                  openPrivacy(output.id, output.source, output.modelVersion);
                }}
              />
            </div>
          </header>
          {output.partial && <p className="text-small text-ink2">{s.partialHint}</p>}
          {saveError && saveError.id === output.id && (
            <Banner tone="warning">{s.notSaved(saveError.message)}</Banner>
          )}
          <DigestText
            summary={output.summary}
            patterns={output.patterns}
            doctorQuestions={output.doctorQuestions}
          />
          <Disclaimer className="border-t border-line pt-3" />
        </article>
      )}

      <section aria-labelledby={ids.history} className="flex flex-col gap-3">
        <h2 id={ids.history} className="text-section font-bold text-ink">
          {s.historyHeading}
        </h2>
        {digests.error && <Banner tone="warning">{digests.error.message}</Banner>}
        {digests.loading ? (
          <p role="status" className="text-small text-ink2">
            {strings.loading}
          </p>
        ) : digests.data.length === 0 ? (
          <p className="text-body text-ink2">{s.historyEmpty}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {digests.data.map((d) => (
              <DigestHistoryItem
                key={d.id}
                digest={d}
                now={now}
                onSource={() => {
                  openPrivacy(d.id, d.source, d.modelVersion);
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

function DigestHistoryItem({
  digest,
  now,
  onSource,
}: {
  digest: Digest;
  now: Date;
  onSource: () => void;
}) {
  const { members } = useSession();
  const author = memberFor(members, digest.authorUid);
  const name = author?.displayName || s.formerMember;
  const made = digest.createdAt ?? digest.weekStart;
  return (
    <HistoryItem
      title={s.weekOf(...weekRange(digest.weekStart))}
      subtitle={s.by(name, formatWhen(made, now))}
      authorUid={digest.authorUid}
      authorName={name}
      authorIsOwner={author?.role === 'owner'}
      source={digest.source}
      onSource={onSource}
      badges={digest.partial ? <PartialBadge /> : null}
    >
      <DigestText
        summary={digest.summary}
        patterns={digest.patterns}
        doctorQuestions={digest.doctorQuestions}
        level={4}
      />
    </HistoryItem>
  );
}
