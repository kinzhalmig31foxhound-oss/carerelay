import { useId, useRef, useState, useSyncExternalStore, type SyntheticEvent } from 'react';
import { Plus, ShieldCheck, X } from 'lucide-react';
import {
  getSettings,
  PRIVATE_WORD_MAX_CHARS,
  PRIVATE_WORDS_MAX,
  subscribeSettings,
  updateSettings,
} from '../../../ai/settings';
import { setKeepOriginal, useKeepOriginal } from '../../../app/prefs';
import type { CloudConsentPref, PrivacyMode } from '../../../model';
import { strings } from '../../../strings';
import { Button, TextField } from '../../components';
import { cx } from '../../components/cx';
import { checkPrivateWord, type PrivateWordProblem } from './helpers';
import { useFlash } from './hooks';
import { SettingsSection, StatusLine, SubBlock } from './parts';

const s = strings.app.more;

interface Choice<T extends string> {
  value: T;
  label: string;
  hint: string;
  tag?: string;
}

/** Radio group as large tappable cards (whole card is the label, >= 44 px). */
function RadioCards<T extends string>({
  name,
  legend,
  choices,
  value,
  onChange,
  disabled = false,
  disabledHint,
}: {
  name: string;
  legend: string;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  disabledHint?: string;
}) {
  const base = useId();
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={disabled && disabledHint ? `${base}-disabled` : undefined}
      className="flex min-w-0 flex-col gap-2"
    >
      <legend className="mb-2 text-body font-bold text-ink">{legend}</legend>
      {disabled && disabledHint && (
        <p id={`${base}-disabled`} className="text-small text-ink2">
          {disabledHint}
        </p>
      )}
      <div className="grid gap-2 medium:grid-cols-2">
        {choices.map((c) => {
          const id = `${base}-${c.value}`;
          const checked = c.value === value;
          return (
            <div
              key={c.value}
              className={cx(
                'relative flex min-h-11 items-start gap-3 rounded-input border p-3',
                'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary has-[:focus-visible]:outline-solid',
                checked && !disabled
                  ? 'border-primary bg-primary-soft ring-1 ring-primary'
                  : 'border-line bg-surface',
                disabled ? 'bg-surface2' : 'hover:border-ink2',
              )}
            >
              <input
                id={id}
                type="radio"
                name={name}
                value={c.value}
                checked={checked}
                onChange={() => {
                  onChange(c.value);
                }}
                aria-describedby={`${id}-hint`}
                className="mt-1 size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-none disabled:cursor-not-allowed"
              />
              <div className="flex min-w-0 flex-col gap-1">
                {/* The label's ::after covers the whole card, so a tap anywhere selects it. */}
                <label
                  htmlFor={id}
                  className={cx(
                    'flex flex-wrap items-center gap-2 font-bold text-ink after:absolute after:inset-0 after:rounded-input',
                    disabled ? 'cursor-not-allowed' : 'cursor-pointer',
                  )}
                >
                  {c.label}
                  {c.tag && (
                    <span className="rounded-chip bg-surface px-2 py-0.5 text-chip font-semibold text-primary outline-1 outline-primary outline-solid">
                      {c.tag}
                    </span>
                  )}
                </label>
                <span id={`${id}-hint`} className="text-small text-ink2">
                  {c.hint}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

const MODE_CHOICES: readonly Choice<PrivacyMode>[] = [
  { value: 'smart', label: s.privacy.smart, hint: s.privacy.smartHint, tag: s.privacy.smartTag },
  { value: 'private', label: s.privacy.private, hint: s.privacy.privateHint },
];

const CONSENT_CHOICES: readonly Choice<CloudConsentPref>[] = [
  { value: 'ask', label: s.privacy.ask, hint: s.privacy.askHint },
  { value: 'always', label: s.privacy.always, hint: s.privacy.alwaysHint },
];

function problemText(p: PrivateWordProblem): string {
  switch (p) {
    case 'empty':
      return s.words.errorEmpty;
    case 'long':
      return s.words.errorLong(PRIVATE_WORD_MAX_CHARS);
    case 'duplicate':
      return s.words.errorDuplicate;
    case 'full':
      return s.words.errorFull(PRIVATE_WORDS_MAX);
  }
}

/** Private words editor (6.6 step 1): local only, limits from ai/settings.ts. */
function PrivateWords({ words }: { words: readonly string[] }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useFlash();
  const inputRef = useRef<HTMLInputElement>(null);

  function add(e: SyntheticEvent) {
    e.preventDefault();
    const problem = checkPrivateWord(draft, words, {
      maxWords: PRIVATE_WORDS_MAX,
      maxChars: PRIVATE_WORD_MAX_CHARS,
    });
    if (problem) {
      setError(problemText(problem));
      inputRef.current?.focus();
      return;
    }
    const word = draft.trim();
    updateSettings({ privateWords: [...words, word] });
    setDraft('');
    setError(null);
    setFlash(s.words.added(word));
  }

  function remove(word: string) {
    updateSettings({ privateWords: words.filter((w) => w !== word) });
    setError(null);
    setFlash(s.words.removed(word));
    inputRef.current?.focus();
  }

  return (
    <SubBlock title={s.words.heading} headingId="more-words-heading">
      <p className="text-body text-ink2">
        {s.words.body} <strong className="font-bold text-ink">{s.words.stored}</strong>
      </p>

      <form onSubmit={add} noValidate className="flex flex-col gap-3">
        <TextField
          ref={inputRef}
          label={s.words.inputLabel}
          hint={s.words.inputHint(PRIVATE_WORD_MAX_CHARS)}
          value={draft}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          error={error ?? undefined}
          count={
            draft.length > PRIVATE_WORD_MAX_CHARS - 20
              ? { value: draft.trim().length, max: PRIVATE_WORD_MAX_CHARS }
              : undefined
          }
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError(null);
          }}
        />
        <div>
          <Button type="submit" variant="secondary" icon={Plus} className="w-full medium:w-auto">
            {s.words.add}
          </Button>
        </div>
      </form>

      <p className="text-small text-ink2">{s.words.count(words.length, PRIVATE_WORDS_MAX)}</p>

      {words.length === 0 ? (
        <p className="text-small text-ink2">{s.words.empty}</p>
      ) : (
        <ul aria-label={s.words.listLabel} className="flex flex-wrap gap-2">
          {words.map((w) => (
            <li
              key={w}
              className="inline-flex max-w-full items-center gap-1 rounded-chip border border-line bg-surface2 pl-3 text-small font-semibold text-ink"
            >
              <span className="min-w-0 break-words py-1">{w}</span>
              <button
                type="button"
                aria-label={s.words.remove(w)}
                onClick={() => {
                  remove(w);
                }}
                className="cr-touch inline-flex shrink-0 items-center justify-center rounded-chip text-ink2 hover:bg-surface hover:text-ink"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <StatusLine message={flash} />
    </SubBlock>
  );
}

/** "Keep my original note": a real switch (button role=switch), off by default. */
function KeepOriginalSwitch() {
  const on = useKeepOriginal();
  const hintId = useId();
  return (
    <div className="flex min-w-0 flex-col gap-2 border-t border-line pt-5">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-describedby={hintId}
        onClick={() => {
          setKeepOriginal(!on);
        }}
        className="flex min-h-11 w-full items-center justify-between gap-4 rounded-input border border-line bg-surface px-3 py-2 text-left hover:border-ink2"
      >
        <span className="font-bold text-ink">{s.keepOriginal.label}</span>
        <span
          aria-hidden="true"
          className={cx(
            'relative inline-flex h-7 w-12 shrink-0 items-center rounded-chip border-2 transition-colors',
            on ? 'border-primary bg-primary' : 'border-ink2 bg-surface2',
          )}
        >
          <span
            className={cx(
              'absolute size-5 rounded-chip transition-transform',
              on ? 'translate-x-[1.375rem] bg-on-primary' : 'translate-x-0.5 bg-ink2',
            )}
          />
        </span>
      </button>
      <p id={hintId} className="text-small text-ink2">
        {s.keepOriginal.hint}
      </p>
    </div>
  );
}

/** 10.8 AI privacy (F6): Smart / Private only, cloud consent, private words, keep original. */
export function PrivacySection() {
  const settings = useSyncExternalStore(subscribeSettings, getSettings, getSettings);
  const [flash, setFlash] = useFlash();
  const isPrivate = settings.mode === 'private';

  return (
    <SettingsSection
      id="privacy"
      title={s.sections.privacy}
      icon={ShieldCheck}
      description={s.privacy.body}
    >
      <RadioCards
        name="ai-mode"
        legend={s.privacy.modeLegend}
        choices={MODE_CHOICES}
        value={settings.mode}
        onChange={(mode) => {
          updateSettings({ mode });
          setFlash(s.privacy.saved);
        }}
      />
      <RadioCards
        name="cloud-consent"
        legend={s.privacy.consentLegend}
        choices={CONSENT_CHOICES}
        value={settings.cloudConsent}
        disabled={isPrivate}
        disabledHint={s.privacy.consentDisabled}
        onChange={(cloudConsent) => {
          updateSettings({ cloudConsent });
          setFlash(s.privacy.saved);
        }}
      />
      <StatusLine message={flash} />
      <PrivateWords words={settings.privateWords} />
      <KeepOriginalSwitch />
    </SettingsSection>
  );
}
