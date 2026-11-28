import { useEffect, useRef, useState } from 'react';
import { BookOpen, ScrollText, Trash2 } from 'lucide-react';
import { clearLedger } from '../../../ai/ledger';
import type { LedgerRecord } from '../../../model';
import { strings } from '../../../strings';
import { Button, dayLabel, EmptyState, formatTime } from '../../components';
import { formatCount } from './helpers';
import { useFlash, useLedger } from './hooks';
import { ConfirmSheet, SettingsSection, StatusLine } from './parts';

const s = strings.app.more.ledger;

/** Rows shown before "Show more" (the ledger keeps up to 200). */
const PAGE = 20;

function Field({ label, children, wide }: { label: string; children: string; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2 min-w-0 medium:col-span-1' : 'min-w-0'}>
      <dt className="text-chip text-ink2 medium:sr-only">{label}</dt>
      <dd className="min-w-0 break-words text-small font-semibold text-ink tabular-nums">
        {children}
      </dd>
    </div>
  );
}

function Row({ r, now }: { r: LedgerRecord; now: Date }) {
  const at = new Date(r.at);
  return (
    <li className="px-3 py-3 medium:px-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 medium:grid-cols-[1.4fr_1.2fr_1fr_1fr_1.4fr] medium:items-center">
        <Field label={s.time} wide>
          {`${dayLabel(at, now)}, ${formatTime(at)}`}
        </Field>
        <Field label={s.feature}>{s.features[r.feature]}</Field>
        <Field label={s.chars}>{formatCount(r.charsSent)}</Field>
        <Field label={s.hidden}>{formatCount(r.redactions)}</Field>
        <Field label={s.model} wide>
          {r.model}
        </Field>
      </dl>
    </li>
  );
}

/** 10.8 / F11 Privacy Ledger: local list of every cloud request, newest first, live. */
export function LedgerSection() {
  const records = useLedger();
  const [shown, setShown] = useState(PAGE);
  const [confirming, setConfirming] = useState(false);
  const [flash, setFlash] = useFlash();
  const [now] = useState(() => new Date());
  // After "Clear ledger" the button is gone, so focus moves to the section heading instead.
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    document.getElementById('more-ledger-heading')?.focus();
  });

  const totalChars = records.reduce((n, r) => n + r.charsSent, 0);
  const totalHidden = records.reduce((n, r) => n + r.redactions, 0);
  const visible = records.slice(0, shown);
  const remaining = records.length - visible.length;

  return (
    <SettingsSection
      id="ledger"
      title={s.heading}
      icon={ScrollText}
      description={
        <>
          {s.body} <strong className="font-bold text-ink">{s.local}</strong>
        </>
      }
    >
      {records.length === 0 ? (
        <EmptyState title={s.emptyTitle} body={s.emptyBody} icon={BookOpen} headingLevel={3} />
      ) : (
        <>
          <p className="text-body font-bold text-ink">
            {s.summary(records.length, formatCount(totalChars), formatCount(totalHidden))}
          </p>
          <div className="overflow-hidden rounded-card border border-line">
            <div
              aria-hidden="true"
              className="hidden grid-cols-[1.4fr_1.2fr_1fr_1fr_1.4fr] gap-x-4 border-b border-line bg-surface2 px-4 py-2 text-chip font-semibold text-ink2 medium:grid"
            >
              <span>{s.time}</span>
              <span>{s.feature}</span>
              <span>{s.chars}</span>
              <span>{s.hidden}</span>
              <span>{s.model}</span>
            </div>
            <ul aria-label={s.listLabel} className="flex flex-col divide-y divide-line">
              {visible.map((r, i) => (
                <Row key={`${r.at}-${i}`} r={r} now={now} />
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-2 medium:flex-row medium:flex-wrap">
            {remaining > 0 && (
              <Button
                variant="secondary"
                onClick={() => {
                  setShown((n) => n + PAGE);
                }}
              >
                {s.showMore(Math.min(PAGE, remaining))}
              </Button>
            )}
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                setConfirming(true);
              }}
            >
              {s.clear}
            </Button>
          </div>
        </>
      )}
      <StatusLine message={flash} />

      <ConfirmSheet
        open={confirming}
        title={s.clearTitle}
        description={s.clearBody}
        confirmLabel={s.clearYes}
        cancelLabel={s.clearNo}
        onConfirm={() => {
          clearLedger();
          setConfirming(false);
          setShown(PAGE);
          setFlash(s.cleared);
          refocus.current = true;
        }}
        onClose={() => {
          setConfirming(false);
        }}
      />
    </SettingsSection>
  );
}
