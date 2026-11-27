// Firestore document data -> model types (src/model.ts). Defensive: a malformed doc returns null
// (callers skip it) instead of crashing the timeline. Pure functions; take plain data objects so
// they can be unit-tested without Firebase.
import type { CareItem } from '../ai/types';
import type { Circle, Digest, Entry, Handoff, Member, Membership, Role, RouteSource, Source } from '../model';
import { cleanItems } from './sanitize';

type Data = Record<string, unknown>;

const SOURCES: readonly Source[] = ['on_device', 'cloud', 'none', 'seed'];
const ROUTE_SOURCES: readonly RouteSource[] = ['on_device', 'cloud', 'none'];

/** Timestamp-like (Firestore Timestamp, Date, or {seconds, nanoseconds}) -> Date, else null. */
export function toDate(v: unknown): Date | null {
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v : null;
  if (typeof v === 'object' && v !== null) {
    const o = v as { toDate?: unknown; seconds?: unknown; nanoseconds?: unknown };
    if (typeof o.toDate === 'function') {
      const d: unknown = (o.toDate as () => unknown).call(v);
      return d instanceof Date && Number.isFinite(d.getTime()) ? d : null;
    }
    if (typeof o.seconds === 'number') {
      const ns = typeof o.nanoseconds === 'number' ? o.nanoseconds : 0;
      return new Date(o.seconds * 1000 + Math.floor(ns / 1e6));
    }
  }
  return null;
}

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const bool = (v: unknown): boolean => v === true;
const role = (v: unknown): Role | null => (v === 'owner' || v === 'member' ? v : null);
const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];

export function toSource(v: unknown): Source {
  return SOURCES.includes(v as Source) ? (v as Source) : 'none';
}

/** Handoffs/digests use RouteSource; anything else (incl. 'seed') shows as 'none'. */
export function toRouteSource(v: unknown): RouteSource {
  return ROUTE_SOURCES.includes(v as RouteSource) ? (v as RouteSource) : 'none';
}

export function toCircle(id: string, d: Data | undefined): Circle | null {
  if (!d) return null;
  const createdBy = str(d.createdBy);
  if (!createdBy) return null;
  return {
    id,
    name: str(d.name),
    recipientAlias: str(d.recipientAlias),
    createdBy,
    demo: bool(d.demo),
    deleted: bool(d.deleted),
  };
}

export function toMember(uid: string, d: Data | undefined): Member | null {
  if (!d) return null;
  const r = role(d.role);
  if (!r) return null;
  return { uid, role: r, displayName: str(d.displayName), joinedAt: toDate(d.joinedAt) };
}

export function toMembership(id: string, d: Data | undefined): Membership | null {
  if (!d) return null;
  const r = role(d.role);
  if (!r) return null;
  return { circleId: str(d.circleId, id) || id, name: str(d.name), role: r };
}

export function toEntry(id: string, d: Data | undefined, pending: boolean): Entry | null {
  if (!d) return null;
  const occurredAt = toDate(d.occurredAt);
  const authorUid = str(d.authorUid);
  if (!occurredAt || !authorUid) return null;
  const items: CareItem[] = cleanItems(d.items);
  const entry: Entry = {
    id,
    authorUid,
    authorName: str(d.authorName),
    createdAt: toDate(d.createdAt),
    occurredAt,
    items,
    followUps: strList(d.followUps),
    redFlag: bool(d.redFlag),
    source: toSource(d.source),
    modelVersion: str(d.modelVersion),
    edited: bool(d.edited),
    pending,
  };
  if (typeof d.rawNote === 'string') entry.rawNote = d.rawNote;
  return entry;
}

export function toHandoff(id: string, d: Data | undefined): Handoff | null {
  if (!d) return null;
  const fromTime = toDate(d.fromTime);
  const toTime = toDate(d.toTime);
  const authorUid = str(d.authorUid);
  if (!fromTime || !toTime || !authorUid) return null;
  return {
    id,
    authorUid,
    createdAt: toDate(d.createdAt),
    fromTime,
    toTime,
    text: str(d.text),
    source: toRouteSource(d.source),
    modelVersion: str(d.modelVersion),
  };
}

export function toDigest(id: string, d: Data | undefined): Digest | null {
  if (!d) return null;
  const weekStart = toDate(d.weekStart);
  const authorUid = str(d.authorUid);
  if (!weekStart || !authorUid) return null;
  return {
    id,
    authorUid,
    createdAt: toDate(d.createdAt),
    weekStart,
    summary: str(d.summary),
    patterns: strList(d.patterns),
    doctorQuestions: strList(d.doctorQuestions),
    partial: bool(d.partial),
    source: toRouteSource(d.source),
    modelVersion: str(d.modelVersion),
  };
}

/** Members list order: owner first, then by join time (pending last), then uid for stability. */
export function sortMembers(list: Member[]): Member[] {
  return [...list].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
    const ta = a.joinedAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const tb = b.joinedAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    if (ta !== tb) return ta - tb;
    return a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0;
  });
}
