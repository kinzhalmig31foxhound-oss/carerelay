import { useCallback, useEffect, useState } from 'react';

/** How long "Copied" stays on a button. */
export const FLASH_MS = 2000;

/** A short-lived UI state (e.g. "copied") that clears itself after FLASH_MS. */
export function useFlash<T extends string>(): [T | null, (value: T | null) => void] {
  const [value, setValue] = useState<{ v: T | null; n: number }>({ v: null, n: 0 });
  useEffect(() => {
    if (value.v === null) return undefined;
    const t = window.setTimeout(() => {
      setValue((cur) => (cur.n === value.n ? { v: null, n: cur.n } : cur));
    }, FLASH_MS);
    return () => {
      window.clearTimeout(t);
    };
  }, [value]);
  const flash = useCallback((v: T | null) => {
    setValue((cur) => ({ v, n: cur.n + 1 }));
  }, []);
  return [value.v, flash];
}
