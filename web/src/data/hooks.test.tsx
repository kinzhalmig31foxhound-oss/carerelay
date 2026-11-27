import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLive, useOnline, type Starter } from './hooks';
import { DataError } from './errors';
import { localStore, setLocalStore, readJson, writeJson } from './store';

const EMPTY: string[] = [];

function fakeSource() {
  const calls: { key: string; push: (d: string[], c: boolean) => void; fail: (e: DataError) => void; unsub: ReturnType<typeof vi.fn> }[] = [];
  const make = (key: string): Starter<string[]> => (push, fail) => {
    const unsub = vi.fn();
    calls.push({ key, push, fail, unsub });
    return unsub;
  };
  return { calls, make };
}

describe('useLive', () => {
  it('loading -> data -> error; unsubscribes on unmount', () => {
    const src = fakeSource();
    const start = src.make('a');
    const { result, unmount } = renderHook(() => useLive('a', EMPTY, start));
    expect(result.current).toEqual({ data: [], loading: true, error: null, fromCache: false });
    expect(src.calls).toHaveLength(1);
    act(() => { src.calls[0]?.push(['x'], true); });
    expect(result.current).toEqual({ data: ['x'], loading: false, error: null, fromCache: true });
    const err = new DataError('permission', 'no');
    act(() => { src.calls[0]?.fail(err); });
    expect(result.current.error).toBe(err);
    expect(result.current.data).toEqual(['x']); // keeps last data for the same key
    unmount();
    expect(src.calls[0]?.unsub).toHaveBeenCalledTimes(1);
  });

  it('a new key resubscribes and never shows the previous key data', () => {
    const src = fakeSource();
    const startA = src.make('a');
    const startB = src.make('b');
    interface Props { k: string | null; s: Starter<string[]> | null }
    const initialProps: Props = { k: 'a', s: startA };
    const { result, rerender } = renderHook(({ k, s }: Props) => useLive(k, EMPTY, s), { initialProps });
    act(() => { src.calls[0]?.push(['from a'], false); });
    expect(result.current.data).toEqual(['from a']);
    rerender({ k: 'b', s: startB });
    expect(src.calls[0]?.unsub).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ data: [], loading: true });
    act(() => { src.calls[1]?.push(['from b'], false); });
    expect(result.current.data).toEqual(['from b']);
    rerender({ k: null, s: null });
    expect(result.current).toEqual({ data: [], loading: false, error: null, fromCache: false });
  });
});

describe('useOnline', () => {
  it('follows navigator.onLine and online/offline events', () => {
    const spy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const { result } = renderHook(() => useOnline());
    expect(result.current).toBe(true);
    spy.mockReturnValue(false);
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(result.current).toBe(false);
  });
});

describe('local store', () => {
  it('uses window.localStorage in the browser and validates JSON on read', () => {
    setLocalStore(undefined);
    expect(localStore()).toBe(window.localStorage);
    writeJson('k', [1, 2]);
    const isNums = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === 'number');
    expect(readJson('k', isNums, [])).toEqual([1, 2]);
    window.localStorage.setItem('k', '{bad json');
    expect(readJson('k', isNums, [])).toEqual([]);
    window.localStorage.setItem('k', '["a"]');
    expect(readJson('k', isNums, [])).toEqual([]);
  });
});
