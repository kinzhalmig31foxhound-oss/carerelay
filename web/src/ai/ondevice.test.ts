import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DOWNLOAD_FAILED_REASON,
  downloadModel,
  getLanguageModel,
  getOnDeviceStatus,
  isOnDeviceAvailable,
  ON_DEVICE_SESSION_OPTIONS,
  resetOnDeviceForTests,
  subscribeOnDevice,
  UNAVAILABLE_REASON,
} from './ondevice';

type Listener = (e: { loaded: number }) => void;

/** A fake `LanguageModel` global with a controllable availability and download. */
function fakeScope(initial: string) {
  let availability = initial;
  let fire: Listener = () => undefined;
  let finish: () => void = () => undefined;
  let fail: (e: Error) => void = () => undefined;
  const api = {
    availability: vi.fn<(opts?: object) => Promise<string>>(() => Promise.resolve(availability)),
    create: vi.fn(
      (opts?: {
        monitor?: (m: { addEventListener: (t: string, l: Listener) => void }) => void;
      }) => {
        opts?.monitor?.({
          addEventListener: (_t, l) => {
            fire = l;
          },
        });
        return new Promise<{ destroy: () => void }>((resolve, reject) => {
          finish = () => {
            availability = 'available';
            resolve({ destroy: vi.fn() });
          };
          fail = reject;
        });
      },
    ),
  };
  return {
    scope: { LanguageModel: api },
    api,
    set: (v: string) => {
      availability = v;
    },
    progress: (loaded: number) => {
      fire({ loaded });
    },
    finish: () => {
      finish();
    },
    fail: (e: Error) => {
      fail(e);
    },
  };
}

beforeEach(() => {
  resetOnDeviceForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getOnDeviceStatus (F8)', () => {
  it('no LanguageModel global -> unavailable with the F8 reason', async () => {
    expect(getLanguageModel({})).toBeUndefined();
    expect(getLanguageModel({ LanguageModel: { availability: 1 } })).toBeUndefined();
    expect(await getOnDeviceStatus({})).toEqual({
      state: 'unavailable',
      reason: UNAVAILABLE_REASON,
    });
    expect(UNAVAILABLE_REASON).toBe("This device can't run private AI.");
    expect(await isOnDeviceAvailable({})).toBe(false);
  });

  it.each(['available', 'downloadable', 'downloading'] as const)('maps "%s"', async (v) => {
    const f = fakeScope(v);
    expect(await getOnDeviceStatus(f.scope)).toEqual({ state: v });
    expect(await isOnDeviceAvailable(f.scope)).toBe(v === 'available');
  });

  it('"unavailable", unknown values and a throwing availability() -> unavailable', async () => {
    for (const v of ['unavailable', 'readily', 'no', '']) {
      expect(await getOnDeviceStatus(fakeScope(v).scope)).toEqual({
        state: 'unavailable',
        reason: UNAVAILABLE_REASON,
      });
    }
    const broken = {
      LanguageModel: { availability: () => Promise.reject(new Error('x')), create: vi.fn() },
    };
    expect((await getOnDeviceStatus(broken)).state).toBe('unavailable');
  });

  it('passes availability() the same text-only options used for create()', async () => {
    const f = fakeScope('available');
    await getOnDeviceStatus(f.scope);
    expect(f.api.availability).toHaveBeenCalledWith(ON_DEVICE_SESSION_OPTIONS);
  });

  it('reads globalThis.LanguageModel by default', async () => {
    vi.stubGlobal('LanguageModel', fakeScope('available').api);
    expect(await isOnDeviceAvailable()).toBe(true);
  });
});

describe('downloadModel (F8, user tap only)', () => {
  it('reports 0-100 progress via the create({ monitor }) downloadprogress event', async () => {
    const f = fakeScope('downloadable');
    const seen: number[] = [];
    const notified = vi.fn();
    subscribeOnDevice(notified);
    const done = downloadModel((p) => seen.push(p), f.scope);
    await vi.waitFor(() => {
      expect(f.api.create).toHaveBeenCalledTimes(1);
    });
    expect(f.api.create.mock.calls[0]?.[0]).toMatchObject(ON_DEVICE_SESSION_OPTIONS);

    f.progress(0);
    f.progress(0.425);
    expect(await getOnDeviceStatus(f.scope)).toEqual({ state: 'downloading', progress: 43 });
    f.progress(1);
    f.finish();
    expect(await done).toEqual({ state: 'available' });
    expect(seen).toEqual([0, 43, 100]);
    expect(notified).toHaveBeenCalled();
    expect(await getOnDeviceStatus(f.scope)).toEqual({ state: 'available' });
  });

  it('a second tap while downloading returns the same promise (one create call)', async () => {
    const f = fakeScope('downloadable');
    const a = downloadModel(() => undefined, f.scope);
    const b = downloadModel(() => undefined, f.scope);
    expect(b).toBe(a);
    await vi.waitFor(() => {
      expect(f.api.create).toHaveBeenCalledTimes(1);
    });
    f.finish();
    await a;
    expect(f.api.create).toHaveBeenCalledTimes(1);
  });

  it('unavailable or already available -> no create() call', async () => {
    const u = fakeScope('unavailable');
    expect((await downloadModel(() => undefined, u.scope)).state).toBe('unavailable');
    expect(u.api.create).not.toHaveBeenCalled();
    const a = fakeScope('available');
    expect(await downloadModel(() => undefined, a.scope)).toEqual({ state: 'available' });
    expect(a.api.create).not.toHaveBeenCalled();
    expect((await downloadModel(() => undefined, {})).state).toBe('unavailable');
  });

  it('a failed download never throws: state stays downloadable with a reason', async () => {
    const f = fakeScope('downloadable');
    const done = downloadModel(() => undefined, f.scope);
    await vi.waitFor(() => {
      expect(f.api.create).toHaveBeenCalledTimes(1);
    });
    f.fail(new Error('NotAllowedError: needs user activation'));
    expect(await done).toEqual({ state: 'downloadable', reason: DOWNLOAD_FAILED_REASON });
    expect(await getOnDeviceStatus(f.scope)).toEqual({ state: 'downloadable' });
  });
});
