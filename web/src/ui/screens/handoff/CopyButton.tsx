import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { strings } from '../../../strings';
import { Button, type ButtonVariant } from '../../components/Button';
import { cx } from '../../components/cx';
import { copyText } from './share';
import { useFlash } from './useFlash';

export interface CopyButtonProps {
  text: string;
  label: string;
  /** Shown (until the next try) when the clipboard is not available. */
  failText: string;
  variant?: ButtonVariant;
  className?: string;
}

/** Copies `text`; the label turns into "Copied" for 2 s and a status message is announced. */
export function CopyButton({
  text,
  label,
  failText,
  variant = 'secondary',
  className,
}: CopyButtonProps) {
  const [copied, flash] = useFlash<'copied'>();
  const [failed, setFailed] = useState(false);
  async function copy() {
    const ok = await copyText(text);
    setFailed(!ok);
    flash(ok ? 'copied' : null);
  }
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <Button
        variant={variant}
        icon={copied ? Check : Copy}
        onClick={() => {
          void copy();
        }}
      >
        {copied ? strings.common.copied : label}
      </Button>
      <span role="status" className="sr-only">
        {copied ? strings.common.copied : ''}
      </span>
      {failed && <p className="text-small text-ink">{failText}</p>}
    </div>
  );
}
