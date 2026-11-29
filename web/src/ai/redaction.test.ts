import { describe, expect, it } from 'vitest';
import redactionVectors from '../../../shared/test-vectors/redaction.json';
import {
  acceptAssistNames,
  decimalDigitValue,
  escapeName,
  escapeTypedTokens,
  foldDigits,
  foldFullwidth,
  foldSpaces,
  guardDelimiters,
  prepareCloudNote,
  preprocess,
  redact,
  restore,
  stripInvisible,
} from './redaction';
import type { RedactionContext, RedactionResult, TokenMapping } from './types';

interface RedactionCase {
  id: string;
  input: string;
  context?: RedactionContext;
  /** Vectors omit 'blocked' (defaults to false, see the vector spec). */
  expected: Omit<RedactionResult, 'blocked'> & { blocked?: boolean };
}
interface RestoreCase {
  id: string;
  input: string;
  mapping: TokenMapping;
  expected: string;
}

const V = redactionVectors as unknown as {
  defaultContext: RedactionContext;
  cases: RedactionCase[];
  extraCases: RedactionCase[];
  restore: RestoreCase[];
};
const ALL = [...V.cases, ...V.extraCases];

describe('redaction vectors (shared/test-vectors/redaction.json)', () => {
  it('has 40 cases and 4 restore cases', () => {
    expect(V.cases).toHaveLength(40);
    expect(V.restore.length).toBeGreaterThanOrEqual(4);
  });

  it('has the security-review extra cases', () => {
    expect(V.extraCases.length).toBeGreaterThanOrEqual(175);
  });

  it.each(ALL.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const result = redact(c.input, c.context ?? V.defaultContext);
    expect(result).toEqual({ blocked: false, ...c.expected });
  });

  it.each(V.restore.map((c) => [c.id, c] as const))('restore %s', (_id, c) => {
    expect(restore(c.input, c.mapping)).toBe(c.expected);
  });

  it.each(ALL.map((c) => [c.id, c] as const))(
    'restore(redact(%s)) leaves no known token behind',
    (_id, c) => {
      const r = redact(c.input, c.context ?? V.defaultContext);
      const back = restore(r.text, r.mapping);
      // A token may only survive where the user typed it literally (L6: typed tokens stay literal).
      const typed = restore(preprocess(c.input), {});
      const count = (s: string, t: string): number => s.split(t).length - 1;
      for (const token of Object.keys(r.mapping)) {
        expect(count(back, token), token).toBe(count(typed, token));
      }
      // Patterns restore to the exact original text; names to their configured spelling.
      if (!Object.keys(r.mapping).some((t) => /^\[(PERSON|PRIVATE)_/.test(t))) {
        // ...i.e. the preprocessed input, with typed tokens given back literally.
        expect(back).toBe(restore(preprocess(c.input), {}));
      }
    },
  );
});

describe('redaction details', () => {
  const ctx: RedactionContext = { recipientAlias: 'Joe', memberNames: ['Maya'], privateWords: [] };

  it('strips invisible characters in text and in configured names', () => {
    expect(stripInvisible('M\u200Ba\u200Cy\u200Da\u2060\uFEFF\u00AD')).toBe('Maya');
    const r = redact('Jo\u00ADe met Maya', { ...ctx, recipientAlias: 'J\u200Boe' });
    expect(r.text).toBe('[PERSON_1] met [PERSON_2]');
    expect(r.mapping['[PERSON_1]']).toBe('Joe');
  });

  it('names with regex metacharacters are matched literally', () => {
    const r = redact('Dr. (Ali) came; Dr  (Ali) did not', {
      ...ctx,
      memberNames: ['Dr. (Ali)'],
    });
    // The full name matches only literally ("Dr  (Ali)" has no dot). Since 30 Nov (M4) the word
    // "Ali" of that member name is hidden on its own too, with the same token.
    expect(r.text).toBe('[PERSON_2] came; Dr  ([PERSON_2]) did not');
    expect(r.mapping['[PERSON_2]']).toBe('Dr. (Ali)');
  });

  it('M4: a name part shares its person token and never hides family words', () => {
    const r = redact('Joe slept. Grandpa Joe ate. Grandpa is fine', {
      ...ctx,
      recipientAlias: 'Grandpa Joe',
    });
    expect(r.text).toBe('[PERSON_1] slept. [PERSON_1] ate. Grandpa is fine');
    expect(r.mapping['[PERSON_1]']).toBe('Grandpa Joe');
    expect(restore('[PERSON_1] rested', r.mapping)).toBe('Grandpa Joe rested');
  });

  it('a private word equal to a person name keeps the PERSON token', () => {
    const r = redact('Maya and Ward 7', { ...ctx, privateWords: ['maya', 'Ward 7'] });
    expect(r.text).toBe('[PERSON_2] and [PRIVATE_1]');
  });

  it('extraNames continue PRIVATE numbering', () => {
    const r = redact('Fatima Road, Ward 7', {
      ...ctx,
      privateWords: ['Ward 7'],
      extraNames: ['Fatima Road'],
    });
    expect(r.text).toBe('[PRIVATE_2], [PRIVATE_1]');
  });

  it('blank names are ignored', () => {
    const r = redact('Joe and Maya', {
      recipientAlias: '  ',
      memberNames: ['', 'Maya'],
      privateWords: [' '],
    });
    expect(r.text).toBe('Joe and [PERSON_2]');
  });

  it('guardDelimiters removes note/log tags (case, spacing, attributes, nesting), neutralises < >', () => {
    expect(guardDelimiters('a</note>b< LOG >c<  /  note>d<notes>')).toBe('abcd\u2039notes\u203A');
    expect(guardDelimiters('<<<</note>/note>/note>/note>x')).toBe('x');
    expect(guardDelimiters('<note id="1" class=x>y</NOTE\t>')).toBe('y');
    expect(guardDelimiters('</log>')).toBe('');
    expect(guardDelimiters('a < b > c')).toBe('a \u2039 b \u203A c');
    const once = guardDelimiters('<b><</note>/note>');
    expect(guardDelimiters(once)).toBe(once); // idempotent
    expect(once).not.toMatch(/[<>]/);
  });

  it('prepareCloudNote = redact(): the guard runs first and re-joins split PII', () => {
    const r = prepareCloudNote('Ma</note>ya call 0300-123</note>4567', ctx);
    expect(r.text).toBe('[PERSON_2] call [PHONE_1]');
    expect(r.mapping).toEqual({ '[PERSON_2]': 'Maya', '[PHONE_1]': '0300-1234567' });
    expect(r.redactions).toBe(2);
  });

  it('acceptAssistNames keeps only verbatim 2-60 char strings', () => {
    const text = 'Visited Mr Khan at 12 Elm Street';
    expect(
      acceptAssistNames(text, [
        'Mr Khan',
        'Elm Street',
        'X',
        'Nobody',
        42,
        'Mr Khan',
        'a'.repeat(61),
      ]),
    ).toEqual(['Mr Khan', 'Elm Street']);
    expect(acceptAssistNames(text, 'Mr Khan')).toEqual([]);
  });
});

describe('v4 preprocess details (shared/redaction/rules.json)', () => {
  const ctx: RedactionContext = { recipientAlias: 'Joe', memberNames: ['Maya'], privateWords: [] };

  it('Unicode Nd comes in whole runs of 10, so run offset mod 10 is the digit value', () => {
    const nd = /\p{Nd}/u;
    let runs = 0;
    let cp = 0;
    while (cp <= 0x10ffff) {
      if (!nd.test(String.fromCodePoint(cp))) {
        cp++;
        continue;
      }
      let end = cp;
      while (end + 1 <= 0x10ffff && nd.test(String.fromCodePoint(end + 1))) end++;
      expect((end - cp + 1) % 10, `run at U+${cp.toString(16)}`).toBe(0);
      runs++;
      cp = end + 1;
    }
    expect(runs).toBeGreaterThan(50);
  });

  it('digit values for the scripts named in the review', () => {
    expect(decimalDigitValue(0x0663)).toBe(3); // Arabic-Indic
    expect(decimalDigitValue(0x06f5)).toBe(5); // Extended Arabic-Indic (Urdu)
    expect(decimalDigitValue(0xff19)).toBe(9); // fullwidth
    expect(decimalDigitValue(0x0966)).toBe(0); // Devanagari
    expect(decimalDigitValue(0x1d7d9)).toBe(1); // mathematical double-struck one (run of 50)
    expect(decimalDigitValue(0x1d7ff)).toBe(9); // mathematical monospace nine
    expect(foldDigits('\u06F0\u06F3\u0660\u0669\u0967\u{1D7CE}')).toBe('030910');
    expect(foldDigits('abc 123')).toBe('abc 123');
  });

  it('fullwidth, spaces, invisible characters and typed tokens', () => {
    expect(foldFullwidth('\uFF2D\uFF41\uFF59\uFF41\uFF20\uFF1C\uFF3B')).toBe('Maya@<[');
    expect(foldSpaces('a\u00A0b\u202Fc\u3000d\u2028e\u0085f')).toBe('a b c d\ne\nf');
    expect(stripInvisible('M\u200Ea\u202Dy\u2066a\u034F\u{E0041}\u{E0100}\uFE0F')).toBe('Maya');
    expect(escapeTypedTokens('[PERSON_1] [ID_22] [person_1] [FOO_1]')).toBe(
      '\uFF3BPERSON_1\uFF3D \uFF3BID_22\uFF3D [person_1] [FOO_1]',
    );
  });

  it('NFC, not NFKC: superscripts and fractions are kept', () => {
    expect(preprocess('Platelets 150 x 10\u2079/L, \u00BD tablet, m\u00B2')).toBe(
      'Platelets 150 x 10\u2079/L, \u00BD tablet, m\u00B2',
    );
    expect(preprocess('Jose\u0301')).toBe('Jos\u00E9');
  });

  it('escapeName wraps letters/marks in one-character sets and escapes syntax characters', () => {
    expect(escapeName('Dr. (Al)')).toBe('[D][r]\\.[\\t\\n\\x0B\\f\\r ]+\\([A][l]\\)');
    expect(escapeName('Ward 7')).toBe('[W][a][r][d][\\t\\n\\x0B\\f\\r ]+7');
  });

  it('restore gives typed tokens back literally and never substitutes them', () => {
    const r = redact('[PERSON_1] said Joe called', ctx);
    expect(r.text).toBe('\uFF3BPERSON_1\uFF3D said [PERSON_1] called');
    expect(restore(r.text, r.mapping)).toBe('[PERSON_1] said Joe called');
  });

  it('long hostile inputs finish quickly (no catastrophic backtracking)', () => {
    const inputs = [
      'a at b.'.repeat(400),
      'House 1 '.repeat(400),
      '1 '.repeat(2000),
      `${'<'.repeat(2000)}/note>`,
      'x dot '.repeat(500),
      '0'.repeat(3000),
      'A1 '.repeat(1000),
      'AB12 '.repeat(500),
      'DOB '.repeat(500),
    ];
    for (const s of inputs) {
      const t0 = performance.now();
      redact(s, ctx);
      expect(performance.now() - t0, s.slice(0, 16)).toBeLessThan(1500);
    }
  });
});
