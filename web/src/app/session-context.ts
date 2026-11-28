/**
 * Session context, types and hooks (split from the provider so React Fast Refresh works).
 * See session.tsx for the provider.
 */
import { createContext, useContext } from 'react';
import type {
  Circle,
  ConsentFn,
  ConsentRequest,
  Member,
  Membership,
  PrivacySettings,
} from '../model';
import type { DataCtx } from '../data/ctx';
import type { DataError } from '../data/errors';
import type { Profile } from '../data/profile';
import type { RouterContext } from '../ai/router';

export interface PendingConsent {
  request: ConsentRequest;
  resolve: (ok: boolean) => void;
}

export interface Session {
  ctx: DataCtx | null;
  /** true while signing in or loading the circle list for the first time (shell shows Loading). */
  booting: boolean;
  /** Sign-in / Firebase start failed. */
  startError: DataError | null;
  /** null = not loaded yet or no profile doc. */
  profile: Profile | null;
  profileLoaded: boolean;
  refreshProfile: () => Promise<void>;
  memberships: Membership[];
  membershipsLoading: boolean;
  activeCircleId: string | null;
  selectCircle: (cid: string | null) => void;
  circle: Circle | null;
  circleLoading: boolean;
  members: Member[];
  /** The signed-in user's member doc in the active circle. */
  me: Member | undefined;
  isOwner: boolean;
  settings: PrivacySettings;
  online: boolean;
  /** Consent bridge (F6): the router awaits this; ConsentHost renders the sheet. */
  requestConsent: ConsentFn;
  pendingConsent: PendingConsent | null;
  /** Router context for the active circle (names known to the Redaction Shield). */
  routerContext: (onStage?: RouterContext['onStage']) => RouterContext | null;
  /** In-memory only: exact text sent to the cloud per entry/handoff id (privacy sheet, F6). */
  sentTexts: Map<string, string>;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession() outside <SessionProvider>');
  return s;
}

/** For components that may render outside the provider (tests, standalone pages). */
export function useOptionalSession(): Session | null {
  return useContext(SessionContext);
}
