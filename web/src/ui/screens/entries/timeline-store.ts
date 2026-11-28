/**
 * Expanded layout (10.4): the AppShell renders the Timeline list in the left pane and the route in
 * the right pane, so they cannot share React state. The list publishes what it has loaded
 * (including "Load earlier" pages) and the detail pane reads it, so a selected older note is found
 * without a second subscription. In memory only.
 */
import { useSyncExternalStore } from 'react';
import type { Entry } from '../../../model';

export interface TimelineSnapshot {
  cid: string;
  entries: readonly Entry[];
  loading: boolean;
}

let snapshot: TimelineSnapshot | null = null;
const listeners = new Set<() => void>();

export function publishTimeline(next: TimelineSnapshot | null): void {
  if (snapshot === next) return;
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => snapshot;

export function useTimelineSnapshot(): TimelineSnapshot | null {
  return useSyncExternalStore(subscribe, read, read);
}
