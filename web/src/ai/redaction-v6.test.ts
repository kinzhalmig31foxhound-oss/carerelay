// shared v6 / rules.json v5 (security review P1 retest N1-N10): fail closed, input cap, redactAll,
// adversarial inputs, and the new preprocess / name / candidate helpers.
import { describe, expect, it } from 'vitest';
import redactionVectors from '../../../shared/test-vectors/redaction.json';
import rulesJson from '../../../shared/redaction/rules.json';
import {
  RedactionBlockedError,
  escapeName,
  foldDigitLookalikes,
  guardDelimiters,
  prepareCloudNote,
  preprocess,
  redact,
  redactAll,
  processCandidate,
  restore,
  trimTrailingShortGroups,
  vitalsCore,
} from './redaction';
import type { PatternRule } from './redaction';
import type { BlockedReason, RedactionContext, TokenMapping } from './types';

interface GeneratePart {
  prefix?: string;
  unit: string;
  count: number;
}
type Generate = GeneratePart | { parts: GeneratePart[] };
interface BlockedCase {
  id: string;
  generate: Generate;
  expected: {
    text?: string;
    textEqualsInput?: boolean;
    redactions: number;
    mapping: TokenMapping;
    blocked: boolean;
    blockedReason?: BlockedReason;
  };
}
interface MultiCase {
  id: string;
  inputs: (string | { generate: Generate })[];
  expected: {
    texts: string[];
    redactions: number;
    mapping: TokenMapping;
    blocked?: boolean;
    blockedReason?: BlockedReason;
  };
}
interface Adversarial {
  length: number;
  maxMsPerRegex: number;
  units: { id: string; unit: string; prefix?: string }[];
}

const V = redactionVectors as unknown as {
  defaultContext: RedactionContext;
  blockedCases: BlockedCase[];
  multiCases: MultiCase[];
  adversarial: Adversarial;
};
const CAP = rulesJson.limits.maxInputChars;
const ctx: RedactionContext = { recipientAlias: 'Joe', memberNames: ['Maya'], privateWords: [] };

const generate = (g: Generate): string =>
  ('parts' in g ? g.parts : [g]).map((p) => (p.prefix ?? '') + p.unit.repeat(p.count)).join('');

describe('blockedCases (fail closed: rules.json limits / failClosed)', () => {
  it('has the cap boundary and nesting cases', () => {
    expect(V.blockedCases.map((c) => c.id)).toEqual(['RB01', 'RB02', 'RB03', 'RB04', 'RB05']);
  });
  it.each(V.blockedCases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const input = generate(c.generate);
    const r = redact(input, V.defaultContext);
    if (c.expected.textEqualsInput) {
      expect(r).toEqual({ text: input, redactions: 0, mapping: {}, blocked: false });
    } else {
      const want: Record<string, unknown> = {
        text: c.expected.text,
        redactions: c.expected.redactions,
        mapping: c.expected.mapping,
        blocked: c.expected.blocked,
      };
      if (c.expected.blockedReason) want.blockedReason = c.expected.blockedReason;
      expect(r).toEqual(want);
    }
  });
});

describe('multiCases (redactAll: one mapping across texts)', () => {
  it.each(V.multiCases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const inputs = c.inputs.map((x) => (typeof x === 'string' ? x : generate(x.generate)));
    const r = redactAll(inputs, V.defaultContext);
    expect(r).toEqual({ blocked: false, ...c.expected });
  });
  it('restore works line by line with the shared mapping', () => {
    const lines = ['Maya called 0300-1234567', 'call 0300-1234567 back, Maya'];
    const r = redactAll(lines, ctx);
    expect(r.texts).toEqual(['[PERSON_2] called [PHONE_1]', 'call [PHONE_1] back, [PERSON_2]']);
    expect(r.texts.map((t) => restore(t, r.mapping))).toEqual(lines);
  });
  it('empty list gives an empty, unblocked result', () => {
    expect(redactAll([], ctx)).toEqual({ texts: [], redactions: 0, mapping: {}, blocked: false });
  });
});

describe('fail closed: never throws, never returns raw text', () => {
  it('a forced internal error is blocked (internal-error), not thrown', () => {
    const hostile = {
      recipientAlias: 'Joe',
      privateWords: [],
      get memberNames(): string[] {
        throw new Error('boom');
      },
    } as unknown as RedactionContext;
    const r = redact('Maya 0300-1234567', hostile);
    expect(r).toEqual({
      text: '',
      redactions: 0,
      mapping: {},
      blocked: true,
      blockedReason: 'internal-error',
    });
  });
  it('a non-string input is blocked, not thrown', () => {
    const r = redact(null as unknown as string, ctx);
    expect(r.blocked).toBe(true);
    expect(r.blockedReason).toBe('internal-error');
  });
  it('over-cap input: blocked before any processing; text is empty', () => {
    const input = `Maya 0300-1234567 ${'x'.repeat(CAP)}`;
    const r = prepareCloudNote(input, ctx);
    expect(r.blocked).toBe(true);
    expect(r.blockedReason).toBe('input-too-long');
    expect(r.text).toBe('');
    expect(r.mapping).toEqual({});
  });
  it('the cap is checked again after preprocessing (NFC can lengthen text)', () => {
    // U+FB2C (Hebrew shin with dagesh and shin dot) is 1 code unit and becomes 3 under NFC.
    const input = 'שּׁ'.repeat(Math.floor(CAP / 2));
    expect(input.length).toBeLessThanOrEqual(CAP);
    expect(input.normalize('NFC').length).toBeGreaterThan(CAP);
    expect(redact(input, ctx)).toMatchObject({ blocked: true, blockedReason: 'input-too-long' });
  });
  it('deeply nested delimiter tags: guardDelimiters throws the typed error, redact() blocks', () => {
    const nested = `${'<'.repeat(40)}${'/note>'.repeat(40)}Maya`;
    expect(() => guardDelimiters(nested)).toThrow(RedactionBlockedError);
    expect(redact(nested, ctx)).toMatchObject({
      blocked: true,
      blockedReason: 'delimiter-nesting',
      text: '',
    });
  });
  it('a name with nested tags blocks the whole request', () => {
    const name = `${'<'.repeat(40)}${'/note>'.repeat(40)}Maya`;
    expect(redact('hello', { ...ctx, memberNames: [name] }).blocked).toBe(true);
  });
  it('successful results always say blocked: false and carry no blockedReason', () => {
    const r = redact('Maya called', ctx);
    expect(r.blocked).toBe(false);
    expect('blockedReason' in r).toBe(false);
  });
});

describe('adversarial inputs (redaction.json adversarial): full redact() never blocks or hangs', () => {
  const inputs = V.adversarial.units.map((u) => {
    const s = (
      (u.prefix ?? '') + u.unit.repeat(Math.ceil(V.adversarial.length / u.unit.length))
    ).slice(0, V.adversarial.length);
    return [u.id, s] as const;
  });
  it('every input is exactly the contract length', () => {
    for (const [, s] of inputs) expect(s.length).toBe(V.adversarial.length);
  });
  it('full redact() on every 10k-char adversarial input: not blocked, < 1000 ms each (generous for CI load)', () => {
    const slow: string[] = [];
    const big: RedactionContext = {
      recipientAlias: 'Nana',
      memberNames: ['Maya', 'Aunt Rosa', 'مایا'],
      privateWords: ['Ward 7'],
    };
    for (const [id, s] of inputs) {
      const t0 = performance.now();
      const r = redact(s, big);
      const ms = performance.now() - t0;
      expect(r.blocked, id).toBe(false);
      if (ms >= 1000) slow.push(`${id}: ${ms.toFixed(0)} ms`);
    }
    expect(slow).toEqual([]);
  }, 120_000);
});

describe('v5 preprocess and name details', () => {
  it('foldDigitLookalikes: numbers fold, exponents/footnotes stay', () => {
    expect(foldDigitLookalikes('⁰³⁰⁰-¹²³⁴⁵⁶⁷')).toBe('0300-1234567');
    expect(foldDigitLookalikes('⓪③ ❶❾ ₀₉')).toBe('03 19 09');
    expect(foldDigitLookalikes('10⁹/L 10¹²/L m² H₂O x)² a]³')).toBe('10⁹/L 10¹²/L m² H₂O x)² a]³');
    expect(foldDigitLookalikes('m¹²³')).toBe('m123'); // run of 3: always folded
    expect(foldDigitLookalikes('²')).toBe('2'); // nothing before it: folded
  });
  it('preprocess strips U+2800 and U+FFFC and neutralises look-alike brackets', () => {
    expect(preprocess('Ma⠀y￼a 〈b〉 ⟨c⟩ ˂d˃')).toBe('Maya ‹b› ‹c› ‹d›');
    expect(preprocess('«quote»')).toBe('«quote»');
  });
  it('escapeName: Arabic-script variant sets and optional tatweel/harakat; Latin unchanged', () => {
    expect(escapeName('Maya')).toBe('[M][a][y][a]');
    const opt = '[\\u0640\\u064B-\\u065F\\u0670]*';
    expect(escapeName('مـایَا')).toBe(
      `[م]${opt}[\\u0627\\u0622\\u0623\\u0625\\u0671]${opt}[\\u064A\\u06CC\\u0649]${opt}[\\u0627\\u0622\\u0623\\u0625\\u0671]${opt}`,
    );
  });
  it('Arabic-script names that differ only by letter variant share one token', () => {
    const r = redact('مايا و مایا', {
      recipientAlias: 'Joe',
      memberNames: ['مایا', 'مايا'],
      privateWords: [],
    });
    expect(r.text).toBe('[PERSON_2] و [PERSON_2]');
    expect(r.mapping).toEqual({ '[PERSON_2]': 'مایا' });
  });
  it('a name made only of tatweel is ignored', () => {
    expect(redact('ــ hi', { ...ctx, memberNames: ['ــ'] }).redactions).toBe(0);
  });
  it('trimTrailingShortGroups follows rules.json PHONE.trimTrailingShortGroups', () => {
    const rule = rulesJson.patterns.find((p) => p.id === 'PHONE')?.trimTrailingShortGroups;
    const cut = (s: string): string => s.slice(0, trimTrailingShortGroups(s, rule));
    expect(cut('0300 123 4567 2')).toBe('0300 123 4567');
    expect(cut('0300 123 4567 10 20 30')).toBe('0300 123 4567');
    expect(cut('123 4567 2')).toBe('123 4567'); // one single digit after >= 7 digits
    expect(cut('123 4567 12')).toBe('123 4567 12'); // 2 digits need >= 10 before them
    expect(cut('+41 79 123 45 67')).toBe('+41 79 123 45 67');
    expect(cut('0300-1234567-12')).toBe('0300-1234567-12'); // no space before the short run
    expect(cut('01 23 45 67 89')).toBe('01 23 45 67 89'); // no long group at all
  });
  it('N1 candidates: the safety net redacts an overflow-rejected candidate as ID', () => {
    // The real PHONE rule's trim and retries hide every case found so far before the net is
    // reached (it is a backstop), so the net is tested with retries switched off.
    const phone = rulesJson.patterns.find((p) => p.id === 'PHONE') as unknown as PatternRule;
    const noRetry: PatternRule = { ...phone, retry: { prefixes: false, suffixes: false } };
    const run = (rule: PatternRule, c: string): [number, number, string][] => {
      const spans: [number, number, string][] = [];
      processCandidate(c, 0, c.length, rule, (s, e, type) => spans.push([s, e, type]));
      return spans;
    };
    // 4+7+2 = 13 digits in the first three groups, 17 in total, a 2-digit later group: overflow fails.
    expect(run(noRetry, '0300 1234567 12 3456')).toEqual([[0, 20, 'ID']]);
    // First three groups hold only 2+2+4 = 8 digits: the net does not apply.
    expect(run(noRetry, '12 34 5678 90 1234 5678')).toEqual([]);
    // Time lists are never caught by the net.
    expect(run(noRetry, '0800 1200 1600 2000 1300')).toEqual([]);
    // With the real rule the prefix retry wins first.
    expect(run(phone, '0300 1234567 12 3456')).toEqual([[0, 12, 'PHONE']]);
  });
});

describe('vitals guard (rules.json PHONE.vitalsGuard)', () => {
  const guard = rulesJson.patterns.find((p) => p.id === 'PHONE')?.vitalsGuard;
  if (!guard) throw new Error('rules.json PHONE.vitalsGuard missing');
  const core = (c: string): string | null => {
    const r = vitalsCore(c, guard);
    return r ? c.slice(r[0], r[1]) : null;
  };
  it('all-vital candidates have no core', () => {
    expect(core('120 80 130 85 125 82')).toBeNull();
    expect(core('98.6 99.1 100.2')).toBeNull();
    expect(core('300 299 1')).toBeNull();
  });
  it('phone signals form the core: leading 0, 4+ digit groups, 3-3-4 windows, + and (', () => {
    expect(core('120 80 0300 1234567 130 85')).toBe('0300 1234567');
    expect(core('72 80 212 555 1234 76 90')).toBe('212 555 1234');
    expect(core('120 80 (051) 234 5678 130')).toBe('(051) 234 5678');
    expect(core('72 80 (212) 555 1234')).toBe('(212) 555 1234'); // '+' never occurs inside a PHONE candidate
    expect(core('72 080 76')).toBe('080'); // 2+ digits with a leading 0 is never a vital value
    expect(core('120 301 80')).toBe('301'); // above maxValue
  });
  it('a group after a sentence boundary is not vital', () => {
    const r = vitalsCore('80. 120 80 130', guard, (pos) => pos < 3);
    expect(r).toEqual([4, 14]);
  });
  it('end to end: vitals stay, phones inside go, keyword and sentence scope', () => {
    expect(redact('BP 120 80 130 85 125 82', ctx).text).toBe('BP 120 80 130 85 125 82');
    expect(redact('bp 120 80 0300 1234567 130 85', ctx).text).toBe('bp 120 80 [PHONE_1] 130 85');
    expect(redact('Ref 120 80 130 85 125', ctx).text).toBe('Ref [PHONE_1]');
    expect(redact('BP 120/80. 120 80 130 85 125', ctx).text).toBe('BP 120/80. [PHONE_1]');
    expect(redact('Pulse 72 80; 212 555 1234', ctx).text).toBe('Pulse 72 80; [PHONE_1]');
  });
});
