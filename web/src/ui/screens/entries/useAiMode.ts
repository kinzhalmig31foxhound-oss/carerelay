/**
 * 10.2 composer AI mode chip: which route a new note will take right now (6.2 order).
 * On-device when the model is available; otherwise Google Cloud with names hidden in Smart mode,
 * or no AI (plain note) in Private mode.
 */
import { useEffect, useState } from 'react';
import { getOnDeviceStatus, subscribeOnDevice } from '../../../ai/ondevice';
import type { OnDeviceState, PrivacyMode } from '../../../model';

export type AiMode = 'on_device' | 'cloud' | 'none';

export function aiModeFor(state: OnDeviceState, mode: PrivacyMode): AiMode {
  if (state === 'available') return 'on_device';
  return mode === 'private' ? 'none' : 'cloud';
}

/** undefined until the on-device status is known (the chip stays hidden rather than guessing). */
export function useAiMode(mode: PrivacyMode): AiMode | undefined {
  const [state, setState] = useState<OnDeviceState | null>(null);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void getOnDeviceStatus().then(
        (status) => {
          if (alive) setState(status.state);
        },
        () => {
          if (alive) setState('unavailable');
        },
      );
    };
    refresh();
    const unsubscribe = subscribeOnDevice(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return state === null ? undefined : aiModeFor(state, mode);
}
