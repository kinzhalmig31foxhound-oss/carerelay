// CareRelay web data layer (Firestore). Every write follows docs/CLIENT_WRITE_CONTRACT.md.
export { getDataCtx, type DataCtx, type WriteResult } from './ctx';
export { DataError, MESSAGES, toDataError, type DataErrorCode } from './errors';
export { ensureProfile, getProfile, getActiveCircleId, setActiveCircle, type Profile } from './profile';
export {
  createCircle,
  getCircle,
  subscribeCircle,
  subscribeMembers,
  leaveCircle,
  cleanupDeletedCircle,
  removeMember,
  listBans,
  unbanMember,
  revokeAllInvites,
  deleteCircle,
  resumePendingDelete,
  listPendingDeletes,
  type NewCircle,
  type Ban,
} from './circles';
export {
  subscribeMemberships,
  listMemberships,
  pruneMemberships,
  checkMirror,
  type MirrorState,
} from './memberships';
export {
  createInvite,
  listLocalInvites,
  revokeInvite,
  lookupInvite,
  joinWithCode,
  INVITE_TTL_MS,
  type CreatedInvite,
  type InvitePreview,
  type LocalInvite,
} from './invites';
export { generateInviteCode, normaliseInviteCode, isValidInviteCode, INVITE_ALPHABET } from './codes';
export {
  addEntry,
  updateEntry,
  deleteEntry,
  subscribeEntries,
  PAGE_SIZE,
  type NewEntry,
  type EntryEdit,
  type EntrySource,
  type EntriesState,
  type EntriesSubscription,
} from './entries';
export { getOwnDisplayName } from './names';
export { addHandoff, deleteHandoff, subscribeHandoffs, lastHandoffTime, type NewHandoff } from './handoffs';
export { addDigest, deleteDigest, subscribeDigests, type NewDigest } from './digests';
export { seedDemoCircle, findDemoCircle, DEMO_BANNER, DEMO_CIRCLE_NAME } from './demo';
export { LIMITS } from './sanitize';
export { listEntriesBetween, handoffWindow, digestWindow, type TimeWindow } from './range';
