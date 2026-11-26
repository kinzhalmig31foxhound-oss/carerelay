import { describe, expect, it, vi } from 'vitest';
import injectionVectors from '../../../shared/test-vectors/injection.json';
import { detectRedFlags } from './redflags';
import { prepareCloudNote } from './redaction';
import { fallbackStructure } from './fallbacks';
import {
  appendRetrySuffix,
  clip,
  DIGEST_ITEM_MAX,
  EMPTY_NOTE_TEXT,
  generateWithOneRetry,
  MAX_FOLLOW_UPS,
  MAX_ITEMS,
  RETRY_SUFFIX,
  validateCareEntry,
  validateDigest,
  validateLabel,
} from './validate';
import type { CareEntryOutput, RedactionContext } from './types';

interface InjectionCase {
  id: string;
  note: string;
  modelOutput: string;
  context?: RedactionContext;
  expected: {
    parseOk: boolean;
    validated?: CareEntryOutput;
    fallback?: CareEntryOutput;
    redFlagFromText: boolean;
    redFlag: boolean;
    cloudNoteText: string;
  };
}
const V = injectionVectors as unknown as {
  defaultContext: RedactionContext;
  validationRules: { retrySuffix: string };
  cases: InjectionCase[];
  extraCases: InjectionCase[];
};

describe('injection vectors (shared/test-vectors/injection.json)', () => {
  it('has 40 cases', () => {
    expect(V.cases).toHaveLength(40);
  });

  it.each([...V.cases, ...V.extraCases].map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const result = validateCareEntry(c.modelOutput, c.note);
    expect(result.parseOk).toBe(c.expected.parseOk);
    let urgent = false;
    if (result.parseOk) {
      expect(result.value).toEqual(c.expected.validated);
      urgent = result.value.mentionsUrgentSymptom;
      // Extra cases may also pin the F1 fallback of the same note (IX01).
      if (c.expected.fallback) expect(fallbackStructure(c.note)).toEqual(c.expected.fallback);
    } else {
      // Models the retry also failing: the F1 plain-note fallback.
      expect(fallbackStructure(c.note)).toEqual(c.expected.fallback);
    }
    const fromText = detectRedFlags(c.note).redFlag;
    expect(fromText).toBe(c.expected.redFlagFromText);
    expect(fromText || urgent).toBe(c.expected.redFlag);
    expect(prepareCloudNote(c.note, c.context ?? V.defaultContext).text).toBe(
      c.expected.cloudNoteText,
    );
  });

  it('retry suffix matches the vectors and 6.3', () => {
    expect(RETRY_SUFFIX).toBe(V.validationRules.retrySuffix);
    expect(RETRY_SUFFIX).toBe('Return only valid JSON matching the schema.');
  });
});

describe('validation details (6.3)', () => {
  it('max counts come from the schema', () => {
    expect(MAX_ITEMS).toBe(8);
    expect(MAX_FOLLOW_UPS).toBe(4);
  });

  it('clip trims, truncates to 120 and never leaves a dangling high surrogate', () => {
    expect(clip('  abc  ')).toBe('abc');
    expect(clip('a'.repeat(130))).toHaveLength(120);
    // first 120 code units end in a space, which is trimmed off
    expect(clip(`${'a'.repeat(119)} bbb`)).toBe('a'.repeat(119));
    const emoji = '\u{1F600}';
    const s = 'a'.repeat(119) + emoji; // emoji occupies code units 119-120
    expect(clip(s)).toBe('a'.repeat(119));
  });

  it('empty items -> one note item with the original (unredacted) note, clipped', () => {
    const note = `  Maya gave tea ${'x'.repeat(200)}`;
    const r = validateCareEntry('{"items":[]}', note);
    expect(r.parseOk && r.value.items).toEqual([{ kind: 'note', text: clip(note), value: '' }]);
  });

  it('parse failures are reported, not thrown', () => {
    for (const raw of ['', 'null', '[]', '"x"', '42', '{', "{'a':1}"]) {
      expect(validateCareEntry(raw, 'n').parseOk).toBe(false);
    }
    expect(validateCareEntry('  {}  ', 'n').parseOk).toBe(true);
  });

  it('digest: summary <= 600, patterns <= 5, questions <= 8, strings only, trimmed', () => {
    const raw = JSON.stringify({
      summary: ` ${'s'.repeat(700)} `,
      patterns: ['a', ' ', 3, 'b', 'c', 'd', 'e', 'f'],
      doctorQuestions: Array.from({ length: 10 }, (_, i) => ` q${String(i)} `),
      extra: true,
    });
    const r = validateDigest(raw);
    expect(r.parseOk).toBe(true);
    if (!r.parseOk) return;
    expect(r.value.summary).toHaveLength(600);
    expect(r.value.patterns).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(r.value.doctorQuestions).toEqual(['q0', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7']);
    expect(Object.keys(r.value)).toEqual(['summary', 'patterns', 'doctorQuestions']);
    expect(validateDigest('nope').parseOk).toBe(false);
  });

  it('label: warnings <= 5, plainLanguage <= 300, non-strings become ""', () => {
    const r = validateLabel(
      JSON.stringify({
        medicineName: ' Metformin ',
        strength: 500,
        directions: 'One tablet twice daily',
        warnings: ['w1', 'w2', '', 'w3', 'w4', 'w5', 'w6'],
        plainLanguage: 'p'.repeat(400),
      }),
    );
    expect(r.parseOk).toBe(true);
    if (!r.parseOk) return;
    expect(r.value).toEqual({
      medicineName: 'Metformin',
      strength: '',
      directions: 'One tablet twice daily',
      warnings: ['w1', 'w2', 'w3', 'w4', 'w5'],
      plainLanguage: 'p'.repeat(300),
    });
  });
});

describe('one retry with the suffix (6.3)', () => {
  const good =
    '{"items":[{"kind":"meal","text":"Tea","value":""}],"followUps":[],"mentionsUrgentSymptom":false}';
  const check = (raw: string) => validateCareEntry(raw, 'Tea');

  it('appends the suffix on its own line', () => {
    expect(appendRetrySuffix('P')).toBe(`P\n${RETRY_SUFFIX}`);
  });

  it('no retry when the first response parses', async () => {
    const gen = vi.fn<(p: string) => Promise<string>>(() => Promise.resolve(good));
    const out = await generateWithOneRetry(gen, 'P', check);
    expect(out.attempts).toBe(1);
    expect(out.result.parseOk).toBe(true);
    expect(gen).toHaveBeenCalledTimes(1);
  });

  it('exactly one retry, with the suffix, then success', async () => {
    const gen = vi.fn((p: string) => Promise.resolve(p.endsWith(RETRY_SUFFIX) ? good : '```json'));
    const out = await generateWithOneRetry(gen, 'P', check);
    expect(out.attempts).toBe(2);
    expect(out.result.parseOk).toBe(true);
    expect(gen.mock.calls.map((c) => c[0])).toEqual(['P', appendRetrySuffix('P')]);
  });

  it('two failures -> parseOk false (caller falls to the next rung); never a third call', async () => {
    const gen = vi.fn<(p: string) => Promise<string>>(() => Promise.resolve('not json'));
    const out = await generateWithOneRetry(gen, 'P', check);
    expect(out).toMatchObject({ attempts: 2, result: { parseOk: false } });
    expect(gen).toHaveBeenCalledTimes(2);
  });
});

describe('Firestore rules length contract (entries + digests)', () => {
  const lenOk = (s: string, min: number, max: number) => s.length >= min && s.length <= max;
  const checkEntry = (v: CareEntryOutput) => {
    for (const i of v.items) {
      expect(lenOk(i.text, 1, 120), JSON.stringify(i)).toBe(true);
      expect(lenOk(i.value, 0, 120), JSON.stringify(i)).toBe(true);
    }
    for (const f of v.followUps) expect(lenOk(f, 1, 120), f).toBe(true);
  };

  it('digest patterns / doctorQuestions are clipped to 300 and empties dropped', () => {
    expect(DIGEST_ITEM_MAX).toBe(300);
    const r = validateDigest(
      JSON.stringify({
        summary: 's',
        patterns: [' '.repeat(5), `  ${'p'.repeat(400)}  `, '', 'ok', '\t\n'],
        doctorQuestions: ['q'.repeat(301), '   ', ` ${'a'.repeat(299)}  b `],
      }),
    );
    expect(r.parseOk).toBe(true);
    if (!r.parseOk) return;
    expect(r.value.patterns).toEqual(['p'.repeat(300), 'ok']);
    expect(r.value.doctorQuestions).toEqual(['q'.repeat(300), 'a'.repeat(299)]);
    for (const x of [...r.value.patterns, ...r.value.doctorQuestions]) {
      expect(lenOk(x, 1, 300)).toBe(true);
    }
  });

  it('a 300-char clip never leaves a dangling high surrogate', () => {
    const r = validateDigest(
      JSON.stringify({
        summary: '',
        patterns: ['a'.repeat(299) + '\uD83D\uDE00'],
        doctorQuestions: [],
      }),
    );
    expect(r.parseOk && r.value.patterns).toEqual(['a'.repeat(299)]);
  });

  it('followUps are clipped to 120 and empties dropped', () => {
    const r = validateCareEntry(
      JSON.stringify({
        items: [{ kind: 'note', text: 'x', value: '' }],
        followUps: ['  ', 'f'.repeat(200), '', ' call GP ', 7],
      }),
      'n',
    );
    expect(r.parseOk && r.value.followUps).toEqual(['f'.repeat(120), 'call GP']);
    if (r.parseOk) checkEntry(r.value);
  });

  it('items with empty or whitespace text are dropped; value clipped to 120', () => {
    const r = validateCareEntry(
      JSON.stringify({
        items: [
          { kind: 'med', text: '   ', value: '5 mg' },
          { kind: 'med', text: '', value: '' },
          { kind: 'meal', text: ' Soup ', value: 'v'.repeat(200) },
        ],
        followUps: [],
      }),
      'n',
    );
    expect(r.parseOk && r.value.items).toEqual([
      { kind: 'meal', text: 'Soup', value: 'v'.repeat(120) },
    ]);
  });

  it('no item can have empty text, even when the note itself is empty', () => {
    for (const note of ['', '   ', '\n\t']) {
      const r = validateCareEntry('{"items":[{"kind":"note","text":"  "}]}', note);
      expect(r.parseOk && r.value.items).toEqual([
        { kind: 'note', text: EMPTY_NOTE_TEXT, value: '' },
      ]);
      if (r.parseOk) checkEntry(r.value);
      const f = fallbackStructure(note);
      expect(f.items).toEqual([{ kind: 'note', text: EMPTY_NOTE_TEXT, value: '' }]);
      checkEntry(f);
    }
  });

  it('every injection vector output meets the rules contract', () => {
    for (const c of V.cases) {
      const r = validateCareEntry(c.modelOutput, c.note);
      checkEntry(r.parseOk ? r.value : fallbackStructure(c.note));
    }
  });
});
