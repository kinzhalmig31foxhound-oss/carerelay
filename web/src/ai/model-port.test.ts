import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGenerativeModel, InferenceMode } from 'firebase/ai';
import careSchema from '../../../shared/schemas/care-entry.schema.json';
import digestSchema from '../../../shared/schemas/digest.schema.json';
import { loadAI } from '../firebase';
import {
  buildHybridParams,
  CLOUD_TIMEOUT_MS,
  FakeModelPort,
  FirebaseModelPort,
  isEmulatorTarget,
  mapInferenceSource,
  type ModelRequest,
} from './model-port';
import { ON_DEVICE_SESSION_OPTIONS } from './ondevice';
import { validateCareEntry, validateDigest } from './validate';

// The real SDK entry points are mocked: no test may reach Firebase or Google servers.
vi.mock('firebase/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/ai')>();
  return { ...actual, getGenerativeModel: vi.fn() };
});
vi.mock('../firebase', () => ({ loadAI: vi.fn() }));

const SCHEMA = careSchema as Record<string, unknown>;
/** A request without responseSchema (plain-text feature such as the handoff). */
function plainReq(over: Partial<ModelRequest> = {}): ModelRequest {
  const r = req(over);
  delete r.responseSchema;
  return r;
}

const req = (over: Partial<ModelRequest> = {}): ModelRequest => ({
  mode: 'only_in_cloud',
  model: 'gemini-3.5-flash-lite',
  systemInstruction: 'SYSTEM',
  prompt: 'PROMPT',
  maxOutputTokens: 400,
  responseSchema: SCHEMA,
  ...over,
});

describe('mapInferenceSource', () => {
  it('maps the SDK values and derives only for ONLY_* modes', () => {
    expect(mapInferenceSource('on_device', 'prefer_on_device')).toBe('on_device');
    expect(mapInferenceSource('in_cloud', 'prefer_on_device')).toBe('cloud');
    expect(mapInferenceSource('in_cloud', 'only_on_device')).toBe('cloud'); // SDK wins
    expect(mapInferenceSource(undefined, 'only_on_device')).toBe('on_device');
    expect(mapInferenceSource(undefined, 'only_in_cloud')).toBe('cloud');
    expect(() => mapInferenceSource(undefined, 'prefer_on_device')).toThrow();
    expect(() => mapInferenceSource('elsewhere', 'only_in_cloud')).toThrow();
  });
});

describe('buildHybridParams (option names from ai-public.d.ts)', () => {
  it('cloud only: inCloudParams with JSON schema, no onDeviceParams', () => {
    const p = buildHybridParams(req(), InferenceMode.ONLY_IN_CLOUD);
    expect(p).toEqual({
      mode: 'only_in_cloud',
      inCloudParams: {
        model: 'gemini-3.5-flash-lite',
        systemInstruction: 'SYSTEM',
        generationConfig: {
          maxOutputTokens: 400,
          responseMimeType: 'application/json',
          responseSchema: SCHEMA,
        },
      },
    });
  });

  it('on device: system prompt in initialPrompts, schema as responseConstraint', () => {
    const p = buildHybridParams(req({ mode: 'only_on_device' }), InferenceMode.ONLY_ON_DEVICE);
    expect(p.mode).toBe('only_on_device');
    expect(p.onDeviceParams).toEqual({
      createOptions: {
        ...ON_DEVICE_SESSION_OPTIONS,
        initialPrompts: [{ role: 'system', content: [{ type: 'text', value: 'SYSTEM' }] }],
      },
      promptOptions: { responseConstraint: SCHEMA },
    });
  });

  it('thinkingLevel goes to generationConfig.thinkingConfig; unset = model default', () => {
    const withLevel = buildHybridParams(
      req({ model: 'gemini-3.8-flash', thinkingLevel: 'LOW' }),
      InferenceMode.ONLY_IN_CLOUD,
    );
    expect(withLevel.inCloudParams?.generationConfig?.thinkingConfig).toEqual({
      thinkingLevel: 'LOW',
    });
    const without = buildHybridParams(req(), InferenceMode.ONLY_IN_CLOUD);
    expect(without.inCloudParams?.generationConfig).not.toHaveProperty('thinkingConfig');
  });

  it('plain text (handoff): no responseMimeType / schema / constraint', () => {
    const p = buildHybridParams(plainReq({ mode: 'only_on_device' }), InferenceMode.ONLY_ON_DEVICE);
    expect(p.inCloudParams?.generationConfig).toEqual({ maxOutputTokens: 400 });
    expect(p.onDeviceParams?.promptOptions).toBeUndefined();
  });
});

describe('FirebaseModelPort (SDK mocked)', () => {
  beforeEach(() => {
    vi.mocked(loadAI).mockResolvedValue({
      app: {},
      backend: {},
      location: '',
    } as unknown as Awaited<ReturnType<typeof loadAI>>);
  });

  function sdkReturns(text: string, inferenceSource: string | undefined) {
    const generateContent = vi.fn(() =>
      Promise.resolve({ response: { text: () => text, inferenceSource } }),
    );
    vi.mocked(getGenerativeModel).mockReturnValue({ generateContent } as unknown as ReturnType<
      typeof getGenerativeModel
    >);
    return generateContent;
  }

  it('cloud call: mode ONLY_IN_CLOUD, timeout, prompt; source from response.inferenceSource', async () => {
    const generateContent = sdkReturns('{"a":1}', 'in_cloud');
    const res = await new FirebaseModelPort().generate(req());
    expect(res).toEqual({ text: '{"a":1}', inferenceSource: 'cloud' });
    const [, params, options] = vi.mocked(getGenerativeModel).mock.calls[0] ?? [];
    expect(params).toMatchObject({ mode: InferenceMode.ONLY_IN_CLOUD });
    expect(options).toEqual({ timeout: CLOUD_TIMEOUT_MS });
    expect(generateContent).toHaveBeenCalledWith('PROMPT');
  });

  it('on-device call reports on_device from the SDK', async () => {
    sdkReturns('{}', 'on_device');
    const res = await new FirebaseModelPort().generate(req({ mode: 'only_on_device' }));
    expect(res.inferenceSource).toBe('on_device');
  });

  it('missing inferenceSource with prefer_on_device fails instead of guessing', async () => {
    sdkReturns('{}', undefined);
    await expect(
      new FirebaseModelPort().generate(req({ mode: 'prefer_on_device' })),
    ).rejects.toThrow();
  });
});

describe('FakeModelPort (DEV/TEST FAKE)', () => {
  it('structure: schema-valid JSON built from the note only', async () => {
    const port = new FakeModelPort();
    const note =
      'took 2 BP tablets at 9, bit dizzy after, ate half his lunch. Need to refill metformin';
    const res = await port.generate(req({ prompt: `Current time: x.\n<note>${note}</note>` }));
    const v = validateCareEntry(res.text, note);
    expect(v.parseOk).toBe(true);
    if (!v.parseOk) return;
    expect(v.value.items.map((i) => i.kind)).toEqual(['med', 'symptom', 'meal']);
    expect(v.value.followUps).toEqual(['Need to refill metformin']);
    expect(res.inferenceSource).toBe('cloud');
    expect(port.requests).toHaveLength(1);
  });

  it('digest: schema-valid JSON; handoff: three headings', async () => {
    const port = new FakeModelPort();
    const log =
      '<log>\nMon 09:00 MED: tablets\nMon 09:00 TODO: refill\nMon 10:00 SYMPTOM: dizzy\n</log>';
    const d = await port.generate(req({ prompt: log, responseSchema: digestSchema }));
    expect(validateDigest(d.text).parseOk).toBe(true);
    const h = await port.generate(plainReq({ prompt: log, mode: 'only_on_device' }));
    expect(h.text).toBe(
      'Since last shift:\n- Mon 09:00 MED: tablets\nWatch for:\n- Mon 10:00 SYMPTOM: dizzy\nTo do:\n- Mon 09:00 TODO: refill',
    );
    expect(h.inferenceSource).toBe('on_device');
  });

  it('inferenceSource is configurable', async () => {
    const port = new FakeModelPort({ inferenceSource: () => 'on_device' });
    expect((await port.generate(req())).inferenceSource).toBe('on_device');
  });
});

describe('getModelPort target selection', () => {
  it('emulator mode exactly when VITE_USE_EMULATORS is "1"', () => {
    expect(isEmulatorTarget({ VITE_USE_EMULATORS: '1' })).toBe(true);
    expect(isEmulatorTarget({ VITE_USE_EMULATORS: '1', VITE_FIREBASE_ENV: 'prod' })).toBe(true);
    expect(isEmulatorTarget({})).toBe(false);
    expect(isEmulatorTarget({ VITE_USE_EMULATORS: 'true' })).toBe(false);
  });
});
