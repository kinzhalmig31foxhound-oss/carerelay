import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type SubmitEvent,
} from 'react';
import { ChevronDown, Clock, LoaderCircle } from 'lucide-react';
import type { RouteStage } from '../../model';
import { strings } from '../../strings';
import { Button } from './Button';
import { cx } from './cx';
import {
  dayLabel,
  formatTime,
  isWithinWhenBounds,
  parseLocalInputValue,
  toLocalInputValue,
  whenBounds,
} from './dates';
import { TextField } from './Field';
import { revealOnFocus } from './focus';
import { AiModeChip } from './SourceChip';

/** F1: max 1,200 characters; the counter appears at 1,000. */
export const COMPOSER_MAX = 1200;
export const COMPOSER_COUNTER_AT = 1000;

const s = strings.components.composer;

export interface ComposerProps {
  /** Called with the trimmed note and when it happened. A returned promise keeps the text until it resolves. */
  onSave: (note: string, occurredAt: Date) => unknown;
  busy: boolean;
  /** Stage text while a call runs (F1 step 4). */
  stage?: RouteStage | null;
  disabled?: boolean;
  /** 10.2 AI mode chip (current routing). Hidden when not set. */
  aiMode?: 'on_device' | 'cloud' | 'none';
  /** Optional controlled draft (e.g. example chips that prefill the composer). */
  value?: string;
  onChange?: (value: string) => void;
  /** Clock (tests). */
  now?: () => Date;
}

type Band = 0 | 1 | 2;
const band = (n: number): Band => (n >= COMPOSER_MAX ? 2 : n >= COMPOSER_COUNTER_AT ? 1 : 0);

/** 10.2 composer card: note textarea, counter, "When?" picker, AI mode chip, Save note. */
export function Composer({
  onSave,
  busy,
  stage = null,
  disabled = false,
  aiMode,
  value,
  onChange,
  now = () => new Date(),
}: ComposerProps) {
  const id = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const whenInputId = `${id}-when-input`;
  const [draft, setDraft] = useState('');
  const text = value ?? draft;
  const [announcement, setAnnouncement] = useState('');
  const [whenOpen, setWhenOpen] = useState(false);
  const [whenValue, setWhenValue] = useState('');
  const [whenError, setWhenError] = useState(false);

  // 9.5: auto-grow to 8 lines, then scroll (max-height in CSS).
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);

  function setText(next: string) {
    const clipped = next.slice(0, COMPOSER_MAX);
    const before = band(text.length);
    const after = band(clipped.length);
    if (after > before) {
      setAnnouncement(after === 2 ? s.limitReached : s.remaining(COMPOSER_MAX - clipped.length));
    } else if (after === 0 && before > 0) {
      setAnnouncement('');
    }
    if (value === undefined) setDraft(clipped);
    onChange?.(clipped);
  }

  const trimmed = text.trim();
  const canSave = trimmed.length > 0 && !disabled;
  const current = now();
  const bounds = whenBounds(current);
  const picked = whenValue ? parseLocalInputValue(whenValue) : null;
  const whenText = picked ? `${dayLabel(picked, current)} ${formatTime(picked)}` : s.now;

  function resolveWhen(): Date | null {
    const at = now();
    if (!whenValue) return at;
    const d = parseLocalInputValue(whenValue);
    return d && isWithinWhenBounds(d, at) ? d : null;
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || busy) return;
    const occurredAt = resolveWhen();
    if (!occurredAt) {
      setWhenOpen(true);
      setWhenError(true);
      requestAnimationFrame(() => document.getElementById(whenInputId)?.focus());
      return;
    }
    const reset = () => {
      setText('');
      setAnnouncement('');
      setWhenValue('');
      setWhenOpen(false);
      setWhenError(false);
    };
    const result = onSave(trimmed, occurredAt);
    if (result instanceof Promise) {
      result.then(reset, () => undefined);
    } else {
      reset();
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  const showCounter = text.length >= COMPOSER_COUNTER_AT;
  const stageText = busy && stage ? s.stage[stage] : '';

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={s.label}
      className="flex flex-col gap-3 rounded-[28px] bg-surface p-3 shadow-[var(--shadow-floating)] outline outline-1 outline-line/60 transition-[outline-color,box-shadow] duration-300 focus-within:outline-2 focus-within:outline-primary"
    >
      <label htmlFor={`${id}-note`} className="sr-only">
        {s.label}
      </label>
      <textarea
        ref={textareaRef}
        id={`${id}-note`}
        rows={3}
        value={text}
        maxLength={COMPOSER_MAX}
        placeholder={s.placeholder}
        disabled={disabled}
        aria-describedby={showCounter ? `${id}-counter` : undefined}
        onChange={(e) => {
          setText(e.target.value);
        }}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          revealOnFocus(e.currentTarget);
        }}
        className="max-h-[14rem] min-h-28 w-full resize-none overflow-y-auto rounded-[20px] bg-transparent px-3 pb-2 pt-3 text-[1.1875rem] leading-[1.5] text-ink placeholder:text-ink2 focus-visible:outline-none disabled:opacity-40"
      />
      <p className="sr-only" aria-live="polite" data-testid="composer-announcement">
        {announcement}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={whenOpen}
          aria-controls={`${id}-when`}
          onClick={() => {
            setWhenOpen((o) => !o);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-chip bg-surface2 px-3.5 text-small text-ink transition-colors hover:bg-primary-soft"
        >
          <Clock size={16} aria-hidden="true" className="shrink-0 text-ink2" />
          <span className="font-bold">{s.when}</span>
          <span>{whenText}</span>
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={cx('shrink-0 transition-transform duration-200', whenOpen && 'rotate-180')}
          />
        </button>
        {aiMode && <AiModeChip mode={aiMode} />}
        {showCounter && (
          <span
            id={`${id}-counter`}
            data-testid="composer-counter"
            className={cx(
              'ml-auto text-small tabular-nums',
              text.length >= COMPOSER_MAX ? 'font-bold text-danger' : 'text-ink2',
            )}
          >
            {s.counter(text.length, COMPOSER_MAX)}
          </span>
        )}
      </div>

      {whenOpen && (
        <div
          id={`${id}-when`}
          className="flex flex-col gap-2 rounded-[20px] bg-surface2 p-3 medium:flex-row medium:items-end"
        >
          <div className="min-w-0 flex-1">
            <TextField
              id={whenInputId}
              type="datetime-local"
              label={s.whenLabel}
              hint={s.whenHint}
              value={whenValue || toLocalInputValue(current)}
              min={toLocalInputValue(bounds.min)}
              max={toLocalInputValue(bounds.max)}
              error={whenError ? s.whenError : undefined}
              onChange={(e) => {
                const next = e.target.value;
                setWhenValue(next);
                const d = parseLocalInputValue(next);
                setWhenError(!d || !isWithinWhenBounds(d, now()));
              }}
            />
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              setWhenValue('');
              setWhenError(false);
            }}
          >
            {s.useNow}
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-2 medium:flex-row medium:items-center medium:justify-between">
        <p
          role="status"
          className="flex min-h-6 items-center gap-2 text-small text-ink2"
          data-testid="composer-stage"
        >
          {stageText && (
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="shrink-0 animate-spin motion-reduce:animate-none"
            />
          )}
          <span>{stageText}</span>
        </p>
        <Button type="submit" loading={busy} disabled={!canSave} className="w-full medium:w-auto">
          {s.save}
        </Button>
      </div>
    </form>
  );
}
