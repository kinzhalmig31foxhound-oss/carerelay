// Typed errors for the data layer. Every Firestore failure is mapped to one of a few codes with a
// short, calm, plain-English message the UI can show as-is (no jargon, no error codes).

export type DataErrorCode = 'not-valid-code' | 'permission' | 'offline' | 'limit' | 'invalid' | 'unknown';

export class DataError extends Error {
  readonly code: DataErrorCode;

  constructor(code: DataErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'DataError';
    this.code = code;
  }
}

/** Plain-English copy. Kept here so the UI and tests use the same strings. */
export const MESSAGES = {
  codeNotValid: 'Code not valid. Check it, or ask for a new code.',
  banned: "You can't rejoin this circle. Ask the owner.",
  permission: "You don't have access to this.",
  offline: "You're offline. Try again when you're connected.",
  busy: 'Too many requests right now. Try again in a minute.',
  unknown: 'Something went wrong. Please try again.',
  circleLimit: 'You can be in up to 5 circles. Leave one to add another.',
  circleDeleted: 'This circle was deleted by its owner.',
  demoNoInvite: "The demo circle can't invite people.",
  ownerCannotLeave:
    "You're the owner. Remove the others or delete the circle instead of leaving.",
  ownerAlone: "You're the only one here. Delete the circle instead.",
  cannotRemoveSelf: "You can't remove yourself. Delete the circle instead.",
  invitesCancelled:
    'Old codes were cancelled. Share a new code with the people you still want to invite.',
  editOwnOnly: 'You can only change your own entries.',
  tooOld: 'That time is too long ago. Entries can be up to 8 days old.',
  inFuture: "That time is in the future. Pick a time that's already passed.",
  emptyEntry: 'Add something to the entry first.',
  emptyText: 'There is no text to save.',
  nameRequired: 'Please enter a name.',
  profileMissing: 'Please set your name first.',
  notMember: "You're not in this circle any more.",
} as const;

const OFFLINE_CODES = new Set(['unavailable', 'deadline-exceeded']);
const INVALID_CODES = new Set(['invalid-argument', 'failed-precondition', 'out-of-range']);

function firestoreCode(e: unknown): string | undefined {
  if (typeof e === 'object' && e !== null && 'code' in e) {
    const code = e.code;
    if (typeof code === 'string') return code.replace(/^firestore\//, '');
  }
  return undefined;
}

/** True for a Firestore "permission-denied" error (rules said no). */
export function isPermissionDenied(e: unknown): boolean {
  return firestoreCode(e) === 'permission-denied';
}

/** Maps any thrown value to a DataError. `permissionMessage` overrides the generic access text. */
export function toDataError(e: unknown, permissionMessage: string = MESSAGES.permission): DataError {
  if (e instanceof DataError) return e;
  const code = firestoreCode(e);
  if (code === 'permission-denied') return new DataError('permission', permissionMessage, { cause: e });
  if (code !== undefined && OFFLINE_CODES.has(code))
    return new DataError('offline', MESSAGES.offline, { cause: e });
  if (code === 'resource-exhausted') return new DataError('limit', MESSAGES.busy, { cause: e });
  if (code !== undefined && INVALID_CODES.has(code))
    return new DataError('invalid', MESSAGES.unknown, { cause: e });
  return new DataError('unknown', MESSAGES.unknown, { cause: e });
}

/** Throws 'offline' early when the browser knows it has no network (avoids a write that hangs). */
export function requireOnline(): void {
  const nav = (globalThis as { navigator?: { onLine?: unknown } }).navigator;
  if (nav && nav.onLine === false) throw new DataError('offline', MESSAGES.offline);
}
