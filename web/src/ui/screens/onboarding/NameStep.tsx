import { useRef, useState, type SubmitEvent, type RefObject } from 'react';
import { strings } from '../../../strings';
import { LIMITS } from '../../../data';
import { Banner, Button, TextField } from '../../components';
import { NAME_FIELDS, nameErrors, nearLimit, type NameValues } from './validate';
import { StatusLine } from './parts';

const n = strings.app.onboarding.name;

export interface NameStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Current (untrimmed) field values; owned by the parent so going back never loses them. */
  values: NameValues;
  onChange: (field: keyof NameValues, value: string) => void;
  /** Called with trimmed values once every field is valid. */
  onSubmit: (values: NameValues) => void;
  /** Firebase not ready yet, or the circle is being created. */
  loading: boolean;
  /** Another action is running or Firebase failed to start. */
  blocked: boolean;
  status: string;
  error: string | null;
}

/** 10.1 step 3: your name (1-40), what to call the person you care for (1-30), circle name (1-60). */
export function NameStep({
  headingRef,
  values,
  onChange,
  onSubmit,
  loading,
  blocked,
  status,
  error,
}: NameStepProps) {
  const [showErrors, setShowErrors] = useState(false);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const aliasRef = useRef<HTMLInputElement>(null);
  const circleNameRef = useRef<HTMLInputElement>(null);
  const errors = nameErrors(values);
  const shown = (field: keyof NameValues) => (showErrors ? errors[field] : null);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || blocked) return;
    const firstBad = NAME_FIELDS.find((f) => errors[f]);
    if (firstBad) {
      setShowErrors(true);
      const target =
        firstBad === 'displayName'
          ? displayNameRef
          : firstBad === 'alias'
            ? aliasRef
            : circleNameRef;
      target.current?.focus();
      return;
    }
    onSubmit({
      displayName: values.displayName.trim(),
      alias: values.alias.trim(),
      circleName: values.circleName.trim(),
    });
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <img
        src="/photos/caregiver-1200.webp"
        alt=""
        decoding="async"
        className="h-44 w-full rounded-[28px] object-cover object-[50%_35%] shadow-[var(--shadow-floating)] medium:h-56"
      />
      <div className="flex flex-col gap-2">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-title font-bold text-ink focus-visible:outline-offset-4"
        >
          {n.title}
        </h2>
        <p className="text-body text-ink2">{n.intro}</p>
      </div>

      {error && <Banner tone="danger">{error}</Banner>}

      <div className="cr-panel flex flex-col gap-5">
        <TextField
          ref={displayNameRef}
          name="displayName"
          label={n.displayName}
          hint={n.displayNameHint}
          value={values.displayName}
          error={shown('displayName')}
          count={nearLimit(values.displayName, LIMITS.displayName)}
          autoComplete="given-name"
          autoCapitalize="words"
          enterKeyHint="next"
          onChange={(e) => {
            onChange('displayName', e.target.value);
          }}
        />
        <TextField
          ref={aliasRef}
          name="recipientAlias"
          label={n.alias}
          hint={n.aliasHint}
          value={values.alias}
          error={shown('alias')}
          count={nearLimit(values.alias, LIMITS.recipientAlias)}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="next"
          onChange={(e) => {
            onChange('alias', e.target.value);
          }}
        />
        <TextField
          ref={circleNameRef}
          name="circleName"
          label={n.circleName}
          hint={n.circleNameHint}
          value={values.circleName}
          error={shown('circleName')}
          count={nearLimit(values.circleName, LIMITS.circleName)}
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
          onChange={(e) => {
            onChange('circleName', e.target.value);
          }}
        />
      </div>

      <div className="flex flex-col gap-2 medium:items-end">
        <Button
          type="submit"
          fullWidth
          className="medium:w-auto"
          loading={loading}
          aria-disabled={blocked || undefined}
        >
          {n.submit}
        </Button>
        <StatusLine text={status} />
      </div>
    </form>
  );
}
