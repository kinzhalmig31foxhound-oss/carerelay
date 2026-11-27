import { Crown } from 'lucide-react';
import { strings } from '../../strings';
import { avatarClasses, avatarInitial } from './attribution';
import { cx } from './cx';

export interface AvatarProps {
  /** Colour comes from the uid, never the name (contract 7a), so two "Alice"s look different. */
  uid: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  /** Decorative by default (the name is shown next to it). Set to announce the name. */
  label?: string;
  className?: string;
}

const SIZE = { sm: 'size-8 text-small', md: 'size-10 text-body', lg: 'size-14 text-section' };

export function Avatar({ uid, name, size = 'sm', label, className }: AvatarProps) {
  return (
    <span
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      data-avatar-uid={uid}
      className={cx(
        'inline-flex shrink-0 select-none items-center justify-center rounded-chip font-bold',
        SIZE[size],
        avatarClasses(uid),
        className,
      )}
    >
      {avatarInitial(name)}
    </span>
  );
}

/** "Owner" badge: from the member doc role only, never from the name (contract 7a step 2). */
export function OwnerBadge({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1 rounded-chip bg-primary-soft px-2 py-1 text-chip font-semibold text-primary',
        className,
      )}
    >
      <Crown size={14} aria-hidden="true" />
      {strings.components.entry.owner}
    </span>
  );
}
