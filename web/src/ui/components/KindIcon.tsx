import type { Kind } from '../../ai/types';
import { cx } from './cx';
import { KIND_COLOR, KIND_ICON, kindLabel } from './kinds';

export interface KindIconProps {
  kind: Kind;
  size?: number;
  /** Show the kind name next to the icon. Otherwise the icon is decorative and callers add text. */
  withLabel?: boolean;
  /** Icon on a soft surface2 circle (entry cards). */
  framed?: boolean;
  className?: string;
}

/** Kind icon in its kind colour (9.1). Always paired with text, never colour only. */
export function KindIcon({
  kind,
  size = 20,
  withLabel = false,
  framed = false,
  className,
}: KindIconProps) {
  const Icon = KIND_ICON[kind];
  const icon = (
    <Icon
      size={size}
      aria-hidden="true"
      data-kind={kind}
      className={cx('shrink-0', KIND_COLOR[kind])}
    />
  );
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1.5', className)}>
      {framed ? (
        <span className="inline-flex size-9 items-center justify-center rounded-chip bg-surface2">
          {icon}
        </span>
      ) : (
        icon
      )}
      {withLabel && <span>{kindLabel(kind)}</span>}
    </span>
  );
}
