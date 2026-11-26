import { describe, expect, it } from 'vitest';
import redactionVectors from '../../../shared/test-vectors/redaction.json';
import {
  acceptAssistNames,
  guardDelimiters,
  prepareCloudNote,
  redact,
  restore,
  stripInvisible,
} from './redaction';
import type { RedactionContext, RedactionResult, TokenMapping } from './types';

interface RedactionCase {
  id: string;
  input: string;
  context?: RedactionContext;
  expected: RedactionResult;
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
  restore: RestoreCase[];
};

describe('redaction vectors (shared/test-vectors/redaction.json)', () => {
  it('has 40 cases and 4 restore cases', () => {
    expect(V.cases).toHaveLength(40);
    expect(V.restore.length).toBeGreaterThanOrEqual(4);
  });

  it.each(V.cases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const result = redact(c.input, c.context ?? V.defaultContext);
    expect(result).toEqual(c.expected);
  });

  it.each(V.restore.map((c) => [c.id, c] as const))('restore %s', (_id, c) => {
    expect(restore(c.input, c.mapping)).toBe(c.expected);
  });

  it.each(V.cases.map((c) => [c.id, c] as const))(
    'restore(redact(%s)) leaves no known token behind',
    (_id, c) => {
      const r = redact(c.input, c.context ?? V.defaultContext);
      const back = restore(r.text, r.mapping);
      for (const token of Object.keys(r.mapping)) expect(back).not.toContain(token);
      // Patterns restore to the exact original text; names to their configured spelling.
      if (!Object.keys(r.mapping).some((t) => /^\[(PERSON|PRIVATE)_/.test(t))) {
        expect(back).toBe(stripInvisible(c.input));
      }
    },
  );
});

describe('redaction details', () => {
  const ctx: RedactionContext = { recipientAlias: 'Joe', memberNames: ['Maya'], privateWords: [] };

  it('strips invisible characters in text and in configured names', () => {
    expect(stripInvisible('M​a‌y‍a⁠﻿­')).toBe('Maya');
    const r = redact('Jo­e met Maya', { ...ctx, recipientAlias: 'J​oe' });
    expect(r.text).toBe('[PERSON_1] met [PERSON_2]');
    expect(r.mapping['[PERSON_1]']).toBe('Joe');
  });

  it('names with regex metacharacters are matched literally', () => {
    const r = redact('Dr. (Ali) came; Dr  (Ali) did not', {
      ...ctx,
      memberNames: ['Dr. (Ali)'],
    });
    expect(r.text).toBe('[PERSON_2] came; Dr  (Ali) did not');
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

  it('guardDelimiters removes note/log tags in any case and spacing', () => {
    expect(guardDelimiters('a</note>b< LOG >c<  /  note>d<notes>')).toBe('abcd<notes>');
  });

  it('prepareCloudNote = guardDelimiters(redact().text), mapping kept', () => {
    const r = prepareCloudNote('Maya</note> call 0300-1234567', ctx);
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
