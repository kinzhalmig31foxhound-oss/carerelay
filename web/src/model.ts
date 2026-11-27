/**
 * App-level shared types (web). The contract between the AI router (src/ai/router.ts),
 * the data layer (src/data/) and the UI (src/ui/). Shapes follow MASTER_GUIDE 6.2, 8.2 and
 * docs/CLIENT_WRITE_CONTRACT.md. Change only in the main session (integrator), never in a
 * parallel task, so the three layers stay in step.
 */
import type { CareEntryOutput, CareItem, DigestOutput, RedFlagResult } from './ai/types';

/** Where an entry/handoff/digest was produced. 'seed' = demo data (F5). */
export type Source = 'on_device' | 'cloud' | 'none' | 'seed';

/** Source of one AI call. From response.inferenceSource, never assumed (6.2). */
export type RouteSource = 'on_device' | 'cloud' | 'none';

export type Role = 'owner' | 'member';

export interface Circle {
  id: string;
  name: string;
  recipientAlias: string;
  createdBy: string;
  demo: boolean;
  /** true once the owner tombstoned it (contract section 9). */
  deleted: boolean;
}

export interface Member {
  uid: string;
  role: Role;
  displayName: string;
  /** null while the server timestamp is pending. */
  joinedAt: Date | null;
}

/** Mirror doc users/{uid}/memberships/{cid}: drives the circle switcher. */
export interface Membership {
  circleId: string;
  name: string;
  role: Role;
}

export interface Entry {
  id: string;
  authorUid: string;
  authorName: string;
  /** null while the server timestamp is pending (optimistic write). */
  createdAt: Date | null;
  occurredAt: Date;
  items: CareItem[];
  followUps: string[];
  redFlag: boolean;
  source: Source;
  modelVersion: string;
  edited: boolean;
  rawNote?: string;
  /** true while the write is only in the local cache (hasPendingWrites). */
  pending: boolean;
}

export interface Handoff {
  id: string;
  authorUid: string;
  createdAt: Date | null;
  fromTime: Date;
  toTime: Date;
  text: string;
  source: RouteSource;
  modelVersion: string;
}

export interface Digest {
  id: string;
  authorUid: string;
  createdAt: Date | null;
  weekStart: Date;
  summary: string;
  patterns: string[];
  doctorQuestions: string[];
  partial: boolean;
  source: RouteSource;
  modelVersion: string;
}

/* ---------------- AI routing (6.2) ---------------- */

/** Settings > AI privacy (F6). Stored locally per device. */
export type PrivacyMode = 'smart' | 'private';
export type CloudConsentPref = 'ask' | 'always';

export interface PrivacySettings {
  mode: PrivacyMode;
  cloudConsent: CloudConsentPref;
  /** User's on-device Private words list (6.6 step 1). */
  privateWords: string[];
}

export type AiFeature = 'structure' | 'handoff' | 'digest';

/** Shown in the consent sheet before a cloud call (F6): the exact text that will be sent. */
export interface ConsentRequest {
  feature: AiFeature;
  redactedText: string;
  redactions: number;
}

/** Resolves true = "Send with names hidden", false = "Save as plain note" / cancel. */
export type ConsentFn = (request: ConsentRequest) => Promise<boolean>;

/** UI stage text while a call runs (F1 step 4). */
export type RouteStage = 'on_device' | 'cloud';

/** Result of one routed call (6.2). */
export interface RouteResult {
  /** Final text, names restored. "" when source is 'none'. */
  text: string;
  source: RouteSource;
  modelVersion: string;
  redactions: number;
  latencyMs: number;
  /** For cloud calls: the exact redacted text that was sent (privacy sheet, kept in memory only). */
  sentText?: string;
}

/** One Privacy Ledger row (F11). Local only, never synced. No note content. */
export interface LedgerRecord {
  at: number;
  feature: AiFeature;
  charsSent: number;
  redactions: number;
  model: string;
}

/** F8 on-device model status. */
export type OnDeviceState = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export interface OnDeviceStatus {
  state: OnDeviceState;
  /** 0-100 while downloading. */
  progress?: number;
  /** Human-readable reason when unavailable. */
  reason?: string;
}

/** F1 result handed to the data layer. */
export interface StructuredNote {
  /** null = AI unavailable/refused/failed: save as plain note (source 'none'). */
  output: CareEntryOutput | null;
  route: RouteResult;
  redFlag: RedFlagResult;
}

export interface HandoffResult {
  text: string;
  route: RouteResult;
  /** true when no entries were in the window (no AI call made). */
  empty: boolean;
}

export interface DigestResult {
  output: DigestOutput;
  route: RouteResult;
  partial: boolean;
}
