/**
 * App session: data context (Firebase + anonymous sign-in), profile, the user's circles, the
 * active circle with its members, local AI privacy settings, online flag, and the consent bridge
 * between the AI router (F6) and the consent sheet. One provider at the root; screens read it with
 * useSession().
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { ConsentFn } from '../model';
import { SessionContext, type PendingConsent, type Session } from './session-context';
import { sentTexts } from './sent-texts';
import { markKnownVisitor } from './welcome-visit';
import { getProfile, getLocalActiveCircleId, setActiveCircle, type Profile } from '../data/profile';
import { useCircle, useDataCtx, useMembers, useMemberships, useOnline } from '../data/hooks';
import { resumePendingDelete } from '../data/circles';
import { pruneMemberships } from '../data/memberships';
import { getSettings, subscribeSettings } from '../ai/settings';
import type { RouterContext } from '../ai/router';
import demoSeed from '../../../shared/demo-seed.json';

/** Fictional demo personas (F5): hidden like real members before any cloud call in a demo circle. */
const DEMO_PERSONAS: readonly string[] = demoSeed.members;

function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const { ctx, error: startError } = useDataCtx();
  const [profileState, setProfileState] = useState<{ uid: string | null; profile: Profile | null }>(
    { uid: null, profile: null },
  );
  const [chosen, setChosen] = useState<{ uid: string | null; cid: string | null }>({
    uid: null,
    cid: null,
  });
  const [pendingConsent, setPendingConsent] = useState<PendingConsent | null>(null);

  const refreshProfile = useCallback(async () => {
    if (!ctx) return;
    try {
      const profile = await getProfile(ctx);
      setProfileState({ uid: ctx.uid, profile });
    } catch {
      // Offline first start: keep what we have; screens still work from the cache.
      setProfileState((p) => (p.uid === ctx.uid ? p : { uid: ctx.uid, profile: null }));
    }
  }, [ctx]);

  useEffect(() => {
    if (!ctx) return undefined;
    markKnownVisitor(); // signed in once: next visits use the short loading screen
    let alive = true;
    getProfile(ctx).then(
      (profile) => {
        if (alive) setProfileState({ uid: ctx.uid, profile });
      },
      () => {
        // Offline first start: screens still work from the cache.
        if (alive)
          setProfileState((p) => (p.uid === ctx.uid ? p : { uid: ctx.uid, profile: null }));
      },
    );
    return () => {
      alive = false;
    };
  }, [ctx]);

  // App start housekeeping (contract section 9): finish an interrupted circle delete, then drop
  // mirrors of circles this user was removed from or whose owner deleted them. Best effort.
  useEffect(() => {
    if (!ctx) return;
    void resumePendingDelete(ctx)
      .catch(() => [])
      .then(() => pruneMemberships(ctx))
      .catch(() => []);
  }, [ctx]);

  const memberships = useMemberships(ctx);

  // Active circle: explicit choice > device copy > profile > first membership.
  const activeCircleId = useMemo(() => {
    if (!ctx) return null;
    const list = memberships.data;
    const known = (cid: string | null | undefined) =>
      cid && (memberships.loading || list.some((m) => m.circleId === cid)) ? cid : null;
    if (chosen.uid === ctx.uid && chosen.cid !== null) {
      const c = known(chosen.cid);
      if (c) return c;
    }
    const profile = profileState.uid === ctx.uid ? profileState.profile : null;
    return (
      known(getLocalActiveCircleId(ctx.uid)) ??
      known(profile?.activeCircleId) ??
      list[0]?.circleId ??
      null
    );
  }, [ctx, memberships.data, memberships.loading, chosen, profileState]);

  const selectCircle = useCallback(
    (cid: string | null) => {
      if (!ctx) return;
      setChosen({ uid: ctx.uid, cid });
      void setActiveCircle(ctx, cid).synced;
    },
    [ctx],
  );

  const circle = useCircle(ctx, activeCircleId);
  const members = useMembers(ctx, activeCircleId);
  const me = ctx ? members.data.find((m) => m.uid === ctx.uid) : undefined;
  const settings = useSyncExternalStore(subscribeSettings, getSettings, getSettings);
  const online = useOnline();

  const requestConsent = useCallback<ConsentFn>(
    (request) =>
      new Promise<boolean>((resolve) => {
        setPendingConsent({
          request,
          resolve: (ok) => {
            setPendingConsent(null);
            resolve(ok);
          },
        });
      }),
    [],
  );

  const circleData = circle.data;
  const memberList = members.data;
  const routerContext = useCallback(
    (onStage?: RouterContext['onStage']): RouterContext | null => {
      if (!circleData) return null;
      return {
        settings,
        redaction: {
          recipientAlias: circleData.recipientAlias,
          memberNames: [
            ...memberList.map((m) => m.displayName),
            ...(circleData.demo ? DEMO_PERSONAS : []),
          ],
          privateWords: settings.privateWords,
        },
        consent: requestConsent,
        onStage,
        timeZone: localTimeZone(),
      };
    },
    [circleData, memberList, settings, requestConsent],
  );

  const value: Session = {
    ctx,
    booting: !startError && (!ctx || memberships.loading),
    startError,
    profile: ctx && profileState.uid === ctx.uid ? profileState.profile : null,
    profileLoaded: !!ctx && profileState.uid === ctx.uid,
    refreshProfile,
    memberships: memberships.data,
    membershipsLoading: !ctx || memberships.loading,
    activeCircleId,
    selectCircle,
    circle: circleData,
    circleLoading: activeCircleId !== null && circle.loading,
    members: memberList,
    me,
    isOwner: me?.role === 'owner',
    settings,
    online,
    requestConsent,
    pendingConsent,
    routerContext,
    sentTexts,
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
