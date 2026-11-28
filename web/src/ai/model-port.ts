/**
 * ModelPort: the only place that talks to a model (MASTER_GUIDE 6.2, 7.1).
 *
 * - FirebaseModelPort: Firebase AI Logic hybrid inference. Every symbol was checked in the installed
 *   typings (node_modules/@firebase/ai/dist/ai-public.d.ts, firebase@13.4.0 / @firebase/ai 3.1.0) and
 *   the official docs (firebase.google.com/docs/ai-logic/hybrid/web/configuration-options and
 *   .../generate-structured-output):
 *     getGenerativeModel(ai, { mode: InferenceMode.X, inCloudParams: ModelParams,
 *                              onDeviceParams: { createOptions, promptOptions } })
 *     inCloudParams.generationConfig { maxOutputTokens, responseMimeType: 'application/json',
 *                                      responseSchema: <plain JSON Schema> }
 *     onDeviceParams.promptOptions.responseConstraint = <same JSON Schema>
 *     onDeviceParams.createOptions.initialPrompts [{ role: 'system', ... }]  (the SDK's Chrome
 *       adapter only forwards request.contents on device, so the system prompt goes here too)
 *     result.response.text(), result.response.inferenceSource ('on_device' | 'in_cloud')
 * - FakeModelPort: DEV/TEST FAKE. Deterministic, no network, never calls loadAI(). Used by unit
 *   tests and in emulator mode (VITE_USE_EMULATORS=1), where no real Google server may be reached.
 *
 * inferenceSource always comes from the SDK response. Only if the SDK omits it AND the mode is
 * ONLY_ON_DEVICE / ONLY_IN_CLOUD (where the SDK cannot use the other side) is it derived from the
 * mode. With prefer_on_device and no inferenceSource the call fails instead of guessing.
 */
import type { GenerationConfig, HybridParams, InferenceMode, OnDeviceParams } from 'firebase/ai';
import type { RouteSource } from '../model';
import { selectFirebaseConfig } from '../firebase-config';
import { ON_DEVICE_SESSION_OPTIONS } from './ondevice';
import { startAiConfigLoad } from './prompts';

export type PortMode = 'only_on_device' | 'only_in_cloud' | 'prefer_on_device';
export type PortSource = Exclude<RouteSource, 'none'>;

export interface ModelRequest {
  mode: PortMode;
  /** Cloud model name (inCloudParams.model). Ignored on device. */
  model: string;
  systemInstruction: string;
  prompt: string;
  maxOutputTokens: number;
  /** Plain JSON Schema (shared/schemas). Set = JSON output. */
  responseSchema?: Record<string, unknown>;
  /**
   * Cloud only: generationConfig.thinkingConfig.thinkingLevel (ai-public.d.ts ThinkingConfig).
   * Unset = the model's default. MINIMAL is left out on purpose: gemini-3.8-flash rejects it with
   * a 400 (firebase.google.com/docs/ai-logic/thinking, read 29 Nov 2026).
   */
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface ModelResponse {
  text: string;
  inferenceSource: PortSource;
}

export interface ModelPort {
  generate(request: ModelRequest): Promise<ModelResponse>;
}

/** Cloud request timeout (RequestOptions.timeout, ms; SDK default is 180 s). */
export const CLOUD_TIMEOUT_MS = 30_000;

/**
 * Maps the SDK's response.inferenceSource ('on_device' | 'in_cloud') to ours. Undefined is
 * derived from the mode only for the ONLY_* modes; otherwise this throws (never assume).
 */
export function mapInferenceSource(sdkSource: string | undefined, mode: PortMode): PortSource {
  if (sdkSource === 'on_device') return 'on_device';
  if (sdkSource === 'in_cloud') return 'cloud';
  if (sdkSource === undefined && mode === 'only_on_device') return 'on_device';
  if (sdkSource === undefined && mode === 'only_in_cloud') return 'cloud';
  throw new Error(`unknown inferenceSource for mode ${mode}`);
}

/**
 * HybridParams for one request (exported for tests). Cloud: model, system instruction,
 * maxOutputTokens and, for JSON features, responseMimeType + responseSchema (plain JSON Schema,
 * as in the official structured-output sample). Device (not for only_in_cloud): text-only session
 * options, the system prompt as initialPrompts[0], and the same schema as responseConstraint.
 */
export function buildHybridParams(req: ModelRequest, mode: InferenceMode): HybridParams {
  const schema = req.responseSchema;
  const generationConfig: GenerationConfig = { maxOutputTokens: req.maxOutputTokens };
  if (schema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = schema;
  }
  if (req.thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel: req.thinkingLevel };
  const params: HybridParams = {
    mode,
    inCloudParams: {
      model: req.model,
      systemInstruction: req.systemInstruction,
      generationConfig,
    },
  };
  if (req.mode !== 'only_in_cloud') {
    const onDevice: OnDeviceParams = {
      createOptions: {
        ...ON_DEVICE_SESSION_OPTIONS,
        initialPrompts: [
          { role: 'system', content: [{ type: 'text', value: req.systemInstruction }] },
        ],
      },
    };
    if (req.responseSchema) onDevice.promptOptions = { responseConstraint: req.responseSchema };
    params.onDeviceParams = onDevice;
  }
  return params;
}

/**
 * DEV builds only (Vite drops this in release builds): one console line saying which mode/model
 * failed and the SDK's error text, so a failed cloud call can be diagnosed on localhost. Never
 * logs the prompt, the response or any token.
 */
function devLogModelError(req: ModelRequest, error: unknown): void {
  if (!import.meta.env.DEV) return;
  const message = error instanceof Error ? error.message : String(error);
  console.warn(`[CareRelay AI] ${req.mode} ${req.model} failed: ${message.slice(0, 400)}`);
}

/** Real port: Firebase AI Logic (Gemini Developer API backend via firebase.ts loadAI()). */
export class FirebaseModelPort implements ModelPort {
  async generate(req: ModelRequest): Promise<ModelResponse> {
    const [{ getGenerativeModel, InferenceMode, InferenceSource }, { loadAI }] = await Promise.all([
      import('firebase/ai'),
      import('../firebase'),
    ]);
    const ai = await loadAI();
    const modes = {
      only_on_device: InferenceMode.ONLY_ON_DEVICE,
      only_in_cloud: InferenceMode.ONLY_IN_CLOUD,
      prefer_on_device: InferenceMode.PREFER_ON_DEVICE,
    } as const;
    const params = buildHybridParams(req, modes[req.mode]);
    const model = getGenerativeModel(ai, params, { timeout: CLOUD_TIMEOUT_MS });
    let result: Awaited<ReturnType<typeof model.generateContent>>;
    let text: string;
    try {
      result = await model.generateContent(req.prompt);
      text = result.response.text(); // throws if the prompt or candidate was blocked
    } catch (error) {
      devLogModelError(req, error);
      throw error;
    }
    const src = result.response.inferenceSource;
    const sdkSource =
      src === InferenceSource.ON_DEVICE
        ? 'on_device'
        : src === InferenceSource.IN_CLOUD
          ? 'in_cloud'
          : src;
    return { text, inferenceSource: mapInferenceSource(sdkSource, req.mode) };
  }
}

// ---- DEV/TEST FAKE ----------------------------------------------------------------------------

export interface FakeModelPortOptions {
  /**
   * Source the fake reports. Default: from the mode (only_on_device -> on_device,
   * only_in_cloud -> cloud, prefer_on_device -> cloud).
   */
  inferenceSource?: PortSource | ((req: ModelRequest) => PortSource);
  /** Override the reply (tests). Return a string, or throw to simulate a failed call. */
  reply?: (req: ModelRequest, callIndex: number) => string | Promise<string>;
}

const NOTE_RE = /<note>([\s\S]*)<\/note>/;
const LOG_RE = /<log>\n?([\s\S]*?)\n?<\/log>/;

const KIND_WORDS: readonly [string, RegExp][] = [
  ['med', /\b(tablet|tablets|pill|pills|dose|meds?|medicine|insulin|metformin)\b/i],
  ['vitals', /\b(bp|blood pressure|sugar|glucose|temp|temperature|pulse|\d{2,3}\/\d{2,3})\b/i],
  ['symptom', /\b(dizzy|pain|cough|fever|nausea|tired|headache|swollen|breath)\b/i],
  ['meal', /\b(ate|eat|lunch|breakfast|dinner|meal|food|drank|soup)\b/i],
  ['mood', /\b(happy|sad|upset|anxious|calm|confused|mood|cheerful|grumpy)\b/i],
  ['activity', /\b(walk|walked|nap|slept|sleep|exercise|bath|shower)\b/i],
];

function fakeKind(part: string): string {
  for (const [kind, re] of KIND_WORDS) if (re.test(part)) return kind;
  return 'note';
}

/** Structure JSON built only from the note text inside <note>...</note>. */
function fakeStructure(prompt: string): string {
  const note = NOTE_RE.exec(prompt)?.[1] ?? '';
  const parts = note
    .split(/[.,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s !== '');
  const followUps = parts.filter((p) => /\b(need to|remember to|refill|call|book)\b/i.test(p));
  const items = parts
    .filter((p) => !followUps.includes(p))
    .slice(0, 8)
    .map((p) => ({ kind: fakeKind(p), text: p.slice(0, 120), value: '' }));
  return JSON.stringify({
    items,
    followUps: followUps.slice(0, 4).map((f) => f.slice(0, 120)),
    mentionsUrgentSymptom: false,
  });
}

function hasProperty(schema: Record<string, unknown>, name: string): boolean {
  const props = schema.properties;
  return typeof props === 'object' && props !== null && Object.hasOwn(props, name);
}

function logLines(prompt: string): string[] {
  return (LOG_RE.exec(prompt)?.[1] ?? '').split('\n').filter((l) => l.trim() !== '');
}

/** Digest JSON built only from the log lines. */
function fakeDigest(prompt: string): string {
  const lines = logLines(prompt);
  const todos = lines.filter((l) => / TODO: /.test(l)).slice(0, 5);
  return JSON.stringify({
    summary: `Dev fake digest: ${String(lines.length)} log lines.`,
    patterns: todos.map((t) => `Follow-up noted: ${t}`),
    doctorQuestions: [],
  });
}

/** Three-heading handoff built only from the log lines. */
function fakeHandoff(prompt: string): string {
  const lines = logLines(prompt);
  const bullets = (ls: string[]): string[] =>
    ls.length > 0 ? ls.map((l) => `- ${l}`) : ['- Nothing noted'];
  const watch = lines.filter((l) => / (SYMPTOM|URGENT-FLAG): /.test(l)).slice(-4);
  const todo = lines.filter((l) => / TODO: /.test(l)).slice(-4);
  const recent = lines.filter((l) => !watch.includes(l) && !todo.includes(l)).slice(-4);
  return [
    'Since last shift:',
    ...bullets(recent),
    'Watch for:',
    ...bullets(watch),
    'To do:',
    ...bullets(todo),
  ].join('\n');
}

/**
 * DEV/TEST FAKE model. Never touches the network or Firebase. Records every request in
 * `requests` so tests can assert exactly what would have been sent.
 */
export class FakeModelPort implements ModelPort {
  readonly requests: ModelRequest[] = [];
  private readonly options: FakeModelPortOptions;

  constructor(options: FakeModelPortOptions = {}) {
    this.options = options;
  }

  async generate(req: ModelRequest): Promise<ModelResponse> {
    const callIndex = this.requests.length;
    this.requests.push(req);
    const text = this.options.reply
      ? await this.options.reply(req, callIndex)
      : !req.responseSchema
        ? fakeHandoff(req.prompt)
        : hasProperty(req.responseSchema, 'items')
          ? fakeStructure(req.prompt)
          : fakeDigest(req.prompt);
    const src = this.options.inferenceSource;
    const inferenceSource: PortSource =
      typeof src === 'function'
        ? src(req)
        : (src ?? (req.mode === 'only_on_device' ? 'on_device' : 'cloud'));
    return { text, inferenceSource };
  }
}

// ---- factory ----------------------------------------------------------------------------------

/** Emulator mode exactly as firebase.ts decides it (VITE_USE_EMULATORS === '1'). */
export function isEmulatorTarget(env: {
  VITE_FIREBASE_ENV?: string;
  VITE_USE_EMULATORS?: string;
}): boolean {
  return (
    selectFirebaseConfig({
      firebaseEnv: env.VITE_FIREBASE_ENV,
      useEmulators: env.VITE_USE_EMULATORS,
    }).kind === 'emulator'
  );
}

let port: ModelPort | undefined;

/**
 * The app's port: the DEV FAKE in emulator mode (never calls loadAI(); the demo project must not
 * reach Google), the Firebase port otherwise (and Remote Config starts loading in the background).
 */
export function getModelPort(): ModelPort {
  if (port) return port;
  if (isEmulatorTarget(import.meta.env)) {
    port = new FakeModelPort();
  } else {
    void startAiConfigLoad();
    port = new FirebaseModelPort();
  }
  return port;
}
