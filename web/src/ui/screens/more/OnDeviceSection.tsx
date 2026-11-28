import { useState, useSyncExternalStore } from 'react';
import { Lock } from 'lucide-react';
import { downloadModel } from '../../../ai/ondevice';
import { getSettings, subscribeSettings } from '../../../ai/settings';
import { strings } from '../../../strings';
import { Banner, ModelStatusCard } from '../../components';
import { useOnDeviceStatus } from './hooks';
import { AnchorBlock } from './parts';

const s = strings.app.more.ondevice;

/** 10.8 / F8: live on-device AI status and the user-started model download. */
export function OnDeviceSection() {
  const [status, setStatus] = useOnDeviceStatus();
  const [failure, setFailure] = useState<string | null>(null);
  const mode = useSyncExternalStore(subscribeSettings, getSettings, getSettings).mode;

  // downloadModel() runs first and synchronously in the tap: Chrome needs user activation.
  function onDownload() {
    const done = downloadModel((percent) => {
      setStatus({ state: 'downloading', progress: percent });
    });
    setFailure(null);
    setStatus({ state: 'downloading', progress: 0 });
    void done.then((after) => {
      setStatus(after);
      if (after.reason && after.state !== 'unavailable') setFailure(after.reason);
    });
  }

  return (
    <AnchorBlock id="ondevice">
      {status ? (
        <div className="flex flex-col gap-3">
          <ModelStatusCard status={status} onDownload={onDownload} privacyMode={mode} />
          {failure && status.state !== 'downloading' && status.state !== 'available' && (
            <Banner tone="warning" role="alert" title={s.failedTitle}>
              {failure}
            </Banner>
          )}
        </div>
      ) : (
        <section
          aria-labelledby="more-ondevice-heading"
          className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 medium:p-5"
        >
          <h2
            id="more-ondevice-heading"
            className="flex items-center gap-2 text-section font-bold text-ink"
          >
            <Lock size={20} aria-hidden="true" className="shrink-0 text-primary" />
            {strings.components.model.title}
          </h2>
          <p role="status" className="text-body text-ink2">
            {s.checking}
          </p>
        </section>
      )}
    </AnchorBlock>
  );
}
