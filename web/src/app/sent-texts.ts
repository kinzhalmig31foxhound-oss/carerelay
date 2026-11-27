/**
 * In-memory only (never stored or synced): the exact redacted text sent to the cloud, per
 * entry/handoff/digest id, for the privacy sheet during this session (F6).
 */
export const sentTexts = new Map<string, string>();
