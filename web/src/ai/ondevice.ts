/**
 * F8 on-device model status and download (MASTER_GUIDE 5.2 F8, 6.2 step 1, 7.1).
 *
 * Uses Chrome's built-in Prompt API global `LanguageModel` (developer.chrome.com/docs/ai/prompt-api:
 * "The Prompt API uses the Gemini Nano model in Chrome"). Verified shapes:
 * - `LanguageModel.availability(options)` resolves to "unavailable" | "downloadable" |
 *   "downloading" | "available" (developer.chrome.com/docs/ai/get-started).
 * - Always pass availability() the same options used for create()/prompt() (Prompt API docs), so
 *   ON_DEVICE_SESSION_OPTIONS is shared with model-port.ts (onDeviceParams.createOptions).
 * - `LanguageModel.create({ monitor(m) { m.addEventListener('downloadprogress', e => e.loaded) } })`
 *   starts the download; e.loaded is a 0..1 fraction (official samples use `e.loaded * 100` and
 *   `e.loaded === 1`; the SDK typing for initializeDeviceModel says "between 0 and 1").
 *
 * downloadModel() MUST only be called from a user tap (click/key handler): Chrome requires user
 * activation for create() when a download is needed (get-started#user-activation). That is the
 * caller's job (Settings > On-device AI card button). Nothing here downloads on its own.
 *
 * Everything takes an optional `scope` (defaults to globalThis) so tests inject a fake global.
 */
import type { OnDeviceState, OnDeviceStatus } from '../model';

/** F8 copy: shown when the device cannot run the on-device model. */
export const UNAVAILABLE_REASON = "This device can't run private AI.";
/** F8 copy, full sentence for the Settings card. */
export const UNAVAILABLE_DETAIL =
  "This device can't run private AI. CareRelay will use Google Cloud with names hidden, or plain notes in Private mode.";
export const DOWNLOAD_FAILED_REASON = "The download didn't finish. Try again on Wi-Fi.";

/** Model identifier recorded as modelVersion for on-device results (no version is exposed by the API). */
export const ON_DEVICE_MODEL_ID = 'gemini-nano';

/** Text in, text out, English (the SDK default adds image input; CareRelay F1/F3/F9 are text only). */
export const ON_DEVICE_SESSION_OPTIONS = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};

interface DownloadProgressEvent {
  loaded: number;
}
interface DownloadMonitor {
  addEventListener(type: 'downloadprogress', listener: (e: DownloadProgressEvent) => void): void;
}
interface LanguageModelSession {
  destroy?: () => void;
}
/** The subset of the Prompt API global CareRelay uses. */
export interface LanguageModelApi {
  availability(options?: object): Promise<string>;
  create(
    options?: object & { monitor?: (m: DownloadMonitor) => void },
  ): Promise<LanguageModelSession>;
}

const STATES: readonly string[] = ['available', 'downloadable', 'downloading', 'unavailable'];

function isApi(v: unknown): v is LanguageModelApi {
  if (v === null || (typeof v !== 'object' && typeof v !== 'function')) return false;
  const o = v as Record<string, unknown>;
  return typeof o.availability === 'function' && typeof o.create === 'function';
}

/** Feature detection: the `LanguageModel` global, or undefined (phones, other browsers, old Chrome). */
export function getLanguageModel(scope: object = globalThis): LanguageModelApi | undefined {
  const lm = (scope as { LanguageModel?: unknown }).LanguageModel;
  return isApi(lm) ? lm : undefined;
}

const unavailable = (): OnDeviceStatus => ({ state: 'unavailable', reason: UNAVAILABLE_REASON });

// ---- download state (one download per page) + tiny subscribe for the Settings card ----------

let downloading: Promise<OnDeviceStatus> | null = null;
let progress: number | undefined;
const listeners = new Set<() => void>();

function notify(): void {
  for (const l of listeners) l();
}

/** Re-render hook for the F8 card (progress changes). Returns an unsubscribe function. */
export function subscribeOnDevice(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** availability() mapped to a state, ignoring our own download progress. Never throws. */
async function rawStatus(scope: object): Promise<OnDeviceStatus> {
  const lm = getLanguageModel(scope);
  if (!lm) return unavailable();
  let value: string;
  try {
    value = await lm.availability(ON_DEVICE_SESSION_OPTIONS);
  } catch {
    return unavailable();
  }
  if (!STATES.includes(value) || value === 'unavailable') return unavailable();
  return { state: value as OnDeviceState };
}

/** Maps availability() to OnDeviceStatus. Never throws; unknown values count as unavailable. */
export async function getOnDeviceStatus(scope: object = globalThis): Promise<OnDeviceStatus> {
  const s = await rawStatus(scope);
  if (s.state === 'downloading' || (downloading && s.state === 'downloadable')) {
    return progress === undefined ? { state: 'downloading' } : { state: 'downloading', progress };
  }
  return s;
}

/** Gatekeeper step 1 (6.2): true only when a session can be created right now. */
export async function isOnDeviceAvailable(scope: object = globalThis): Promise<boolean> {
  return (await getOnDeviceStatus(scope)).state === 'available';
}

function toPercent(loaded: number): number {
  if (!Number.isFinite(loaded)) return 0;
  return Math.max(0, Math.min(100, Math.round(loaded * 100)));
}

/**
 * F8 "Download private AI model". Call ONLY from a user tap. Starts the download with
 * LanguageModel.create({ monitor }) and reports 0-100 via onProgress. Resolves to the status
 * afterwards; never throws (a failed download keeps state 'downloadable' with a reason).
 * A second call while a download runs returns the same promise.
 */
export function downloadModel(
  onProgress: (percent: number) => void,
  scope: object = globalThis,
): Promise<OnDeviceStatus> {
  if (downloading) return downloading;
  const run = async (): Promise<OnDeviceStatus> => {
    const before = await rawStatus(scope);
    const lm = getLanguageModel(scope);
    if (!lm || before.state === 'unavailable' || before.state === 'available') return before;
    progress = 0;
    notify();
    try {
      const session = await lm.create({
        ...ON_DEVICE_SESSION_OPTIONS,
        monitor(m: DownloadMonitor) {
          m.addEventListener('downloadprogress', (e) => {
            progress = toPercent(e.loaded);
            onProgress(progress);
            notify();
          });
        },
      });
      session.destroy?.(); // the session was only needed to trigger the download
    } catch {
      const after = await rawStatus(scope);
      return after.state === 'unavailable' ? after : { ...after, reason: DOWNLOAD_FAILED_REASON };
    }
    return rawStatus(scope);
  };
  downloading = run().finally(() => {
    downloading = null;
    progress = undefined;
    notify();
  });
  return downloading;
}

/** Test helper: forget any download state. */
export function resetOnDeviceForTests(): void {
  downloading = null;
  progress = undefined;
  listeners.clear();
}
