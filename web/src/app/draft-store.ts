/**
 * Keeps the Log composer's unsaved text in this browser (localStorage, one key per circle), so a
 * reload, a closed tab or a phone killing the tab while the AI works does not lose the note
 * (user test 29 Nov, M5). The text never leaves the device through this store. It is removed once
 * the note is saved. Storage errors (private mode, quota) are ignored: the composer still works.
 */
const PREFIX = 'carerelay.draft.v1.';

function keyFor(circleId: string): string {
  return `${PREFIX}${circleId}`;
}

export function loadDraft(circleId: string): string {
  try {
    return window.localStorage.getItem(keyFor(circleId)) ?? '';
  } catch {
    return '';
  }
}

export function storeDraft(circleId: string, text: string): void {
  try {
    if (text.trim() === '') window.localStorage.removeItem(keyFor(circleId));
    else window.localStorage.setItem(keyFor(circleId), text);
  } catch {
    // ignore: the draft simply is not kept
  }
}

/** Removes the stored draft once that note is saved (also when the Log screen was left meanwhile). */
export function clearSavedDraft(circleId: string, savedNote: string): void {
  try {
    const stored = window.localStorage.getItem(keyFor(circleId));
    if (stored !== null && stored.trim() === savedNote.trim()) {
      window.localStorage.removeItem(keyFor(circleId));
    }
  } catch {
    // ignore
  }
}
