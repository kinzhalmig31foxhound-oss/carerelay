/** CareRelay presentational component library (pure: props in, callbacks out). */
export { Avatar, OwnerBadge, type AvatarProps } from './Avatar';
export {
  Banner,
  DemoBanner,
  Disclaimer,
  OfflineBanner,
  type BannerProps,
  type BannerTone,
} from './Banner';
export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from './Button';
export { PhotoBanner, type PhotoBannerProps } from './PhotoBanner';
export { Composer, COMPOSER_COUNTER_AT, COMPOSER_MAX, type ComposerProps } from './Composer';
export { ConsentSheet, type ConsentSheetProps } from './ConsentSheet';
export { DayHeader, type DayHeaderProps } from './DayHeader';
export { EmptyState, type EmptyStateProps } from './EmptyState';
export { EntryCard, EntrySkeleton, type EntryCardProps } from './EntryCard';
export { EDITOR_TEXT_MAX, EntryEditor, type EntryEditorProps } from './EntryEditor';
export {
  SelectField,
  TextAreaField,
  TextField,
  type SelectFieldProps,
  type TextAreaFieldProps,
  type TextFieldProps,
} from './Field';
export { FilterChips, type FilterChipsProps } from './FilterChips';
export { KindIcon, type KindIconProps } from './KindIcon';
export { Loading } from './Loading';
export { ModelStatusCard, type ModelStatusCardProps } from './ModelStatusCard';
export { PrivacySheet, type PrivacySheetProps } from './PrivacySheet';
export { RedactedText, type RedactedTextProps } from './RedactedText';
export { RedFlagBanner, type RedFlagBannerProps } from './RedFlagBanner';
export { RouteError } from './RouteError';
export { Screen } from './Screen';
export { Sheet, type SheetProps } from './Sheet';
export { AiModeChip, SourceChip, type ChipSource, type SourceChipProps } from './SourceChip';

export {
  AVATAR_PALETTE,
  avatarClasses,
  avatarColorIndex,
  avatarInitial,
  findNameCollisions,
  hashString,
  normalizeName,
} from './attribution';
export {
  dayLabel,
  DEFAULT_LOCALE,
  formatShortDate,
  formatTime,
  groupByDay,
  isWithinWhenBounds,
  MAX_DAYS_BACK,
  parseLocalInputValue,
  toLocalInputValue,
  whenBounds,
  type DayGroup,
} from './dates';
export { ENTRY_FILTERS, matchesFilter, type EntryFilter } from './filters';
export { KIND_COLOR, KIND_ICON, KIND_ORDER, kindLabel } from './kinds';
export { splitRedactionTokens, type TextPart } from './redaction-tokens';
