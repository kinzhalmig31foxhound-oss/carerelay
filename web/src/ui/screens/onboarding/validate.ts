/**
 * Field checks for onboarding and join. Lengths are counted the way the data layer clips them
 * (trimmed, UTF-16 length; data/sanitize.ts), so what passes here is never silently cut.
 */
import { LIMITS } from '../../../data';
import { strings } from '../../../strings';

/** null when 1..max characters after trimming; otherwise the message to show. */
export function textError(
  value: string,
  max: number,
  requiredMessage: string,
  tooLong: (max: number) => string,
): string | null {
  const t = value.trim();
  if (t === '') return requiredMessage;
  if (t.length > max) return tooLong(max);
  return null;
}

/** Show the "n / max" counter only near the limit (keeps the form calm). */
export function nearLimit(value: string, max: number): { value: number; max: number } | undefined {
  const n = value.trim().length;
  return n > max - 10 ? { value: n, max } : undefined;
}

/** Onboarding step 3 fields (untrimmed, as typed). */
export interface NameValues {
  displayName: string;
  alias: string;
  circleName: string;
}

export const NAME_FIELDS = ['displayName', 'alias', 'circleName'] as const;

/** Errors for onboarding step 3: display name 1-40, alias 1-30, circle name 1-60. */
export function nameErrors(v: NameValues): Record<keyof NameValues, string | null> {
  const n = strings.app.onboarding.name;
  const tooLong = strings.app.onboarding.tooLong;
  return {
    displayName: textError(v.displayName, LIMITS.displayName, n.displayNameRequired, tooLong),
    alias: textError(v.alias, LIMITS.recipientAlias, n.aliasRequired, tooLong),
    circleName: textError(v.circleName, LIMITS.circleName, n.circleNameRequired, tooLong),
  };
}

/** Circle name suggested from the alias ("Dad" -> "Dad's care"); empty while there is no alias. */
export function suggestedCircleName(alias: string): string {
  const a = alias.trim();
  return a ? strings.app.onboarding.name.circleNameFrom(a) : '';
}
