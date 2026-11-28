import { useId, type MouseEvent, type RefObject } from 'react';
import { Link } from 'react-router';
import { strings } from '../../../strings';
import { Banner, Button } from '../../components';
import { cx } from '../../components/cx';
import { WelcomeIllustration } from './WelcomeIllustration';
import { LINK_CLASS, StatusLine } from './parts';

export interface WelcomeStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Firebase not ready yet (or demo running): the demo button shows a spinner. */
  demoLoading: boolean;
  /** Everything else is paused (another action is running or Firebase failed to start). */
  demoBlocked: boolean;
  busy: boolean;
  /** Progress text for the live region ("Setting up the demo circle…"). */
  status: string;
  error: string | null;
  onDemo: () => void;
  onCreate: () => void;
}

/** 10.1 step 1: value first. Demo (zero friction), create, or join with a code. */
export function WelcomeStep({
  headingRef,
  demoLoading,
  demoBlocked,
  busy,
  status,
  error,
  onDemo,
  onCreate,
}: WelcomeStepProps) {
  const s = strings.screens.onboarding;
  const w = strings.app.onboarding.welcome;
  const hintId = useId();

  function guardLink(event: MouseEvent<HTMLAnchorElement>) {
    if (busy) event.preventDefault();
  }

  return (
    <div className="flex flex-col gap-7 pt-2 text-left">
      <WelcomeIllustration className="-mx-2 h-auto w-[calc(100%+1rem)] max-w-[30rem] self-center" />

      <div className="flex flex-col gap-4">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="max-w-[15ch] text-display text-ink focus-visible:outline-offset-4"
        >
          {s.title}
        </h1>
        <p className="max-w-[34ch] text-[1.1875rem] leading-[1.55] text-ink2">{s.body}</p>
      </div>

      {error && (
        <Banner tone="danger" className="w-full text-left">
          {error}
        </Banner>
      )}

      <div className="flex w-full flex-col gap-3 medium:flex-row">
        <Button
          fullWidth
          className="medium:w-auto"
          loading={demoLoading}
          aria-disabled={demoBlocked || undefined}
          aria-describedby={hintId}
          onClick={onDemo}
        >
          {w.tryDemo}
        </Button>
        <Button
          variant="secondary"
          fullWidth
          className="medium:w-auto"
          aria-disabled={busy || undefined}
          onClick={onCreate}
        >
          {w.create}
        </Button>
      </div>

      <p id={hintId} className="-mt-2 text-small text-ink2">
        {w.demoHint}
      </p>

      <StatusLine text={status} className="-mt-2 justify-center" />

      <Link
        to="/join"
        className={cx(LINK_CLASS, busy && 'pointer-events-none opacity-40')}
        aria-disabled={busy || undefined}
        onClick={guardLink}
      >
        {w.join}
      </Link>
    </div>
  );
}
