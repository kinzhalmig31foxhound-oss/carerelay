/** React hooks for the More screen: live ledger, live on-device status, flash messages. */
import { useEffect, useRef, useState } from 'react';
import { listLedger, subscribeLedger } from '../../../ai/ledger';
import { getOnDeviceStatus, subscribeOnDevice } from '../../../ai/ondevice';
import type { LedgerRecord, OnDeviceStatus } from '../../../model';

/** F11: newest first, re-read whenever a record is added or the ledger is cleared. */
export function useLedger(): LedgerRecord[] {
  const [records, setRecords] = useState<LedgerRecord[]>(() => listLedger());
  useEffect(
    () =>
      subscribeLedger(() => {
        setRecords(listLedger());
      }),
    [],
  );
  return records;
}

/**
 * F8: availability() on mount and after every download notification. Out-of-order answers are
 * dropped (only the newest request may set the status). null until the first answer.
 */
export function useOnDeviceStatus(): [OnDeviceStatus | null, (status: OnDeviceStatus) => void] {
  const [status, setStatus] = useState<OnDeviceStatus | null>(null);
  useEffect(() => {
    let alive = true;
    let seq = 0;
    const refresh = () => {
      const n = ++seq;
      void getOnDeviceStatus().then((s) => {
        if (alive && n === seq) setStatus(s);
      });
    };
    refresh();
    const unsubscribe = subscribeOnDevice(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return [status, setStatus];
}

/** A short message that clears itself (for a polite live region that stays mounted). */
export function useFlash(ms = 5000): [string, (message: string) => void] {
  const [message, setMessage] = useState('');
  const timer = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );
  function flash(next: string) {
    window.clearTimeout(timer.current);
    setMessage(next);
    timer.current = window.setTimeout(() => {
      setMessage('');
    }, ms);
  }
  return [message, flash];
}
