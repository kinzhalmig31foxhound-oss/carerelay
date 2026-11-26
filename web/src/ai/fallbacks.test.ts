import { describe, expect, it } from 'vitest';
import structureVectors from '../../../shared/test-vectors/structure.json';
import { detectRedFlags } from './redflags';
import { FALLBACK_LABEL, fallbackDigest, fallbackHandoff, fallbackStructure } from './fallbacks';
import type { CareEntryOutput, CompactEntry } from './types';

interface StructureCase {
  id: string;
  note: string;
  redFlag: boolean;
  fallback: CareEntryOutput;
}
interface FallbackCase {
  id: string;
  note: string;
  expected: CareEntryOutput;
}
const V = structureVectors as unknown as { cases: StructureCase[]; fallbackCases: FallbackCase[] };

describe('structure vectors: deterministic parts (shared/test-vectors/structure.json)', () => {
  it('has 30 cases', () => {
    expect(V.cases).toHaveLength(30);
  });
  it.each(V.cases.map((c) => [c.id, c] as const))('%s F1 fallback + red flag', (_id, c) => {
    expect(fallbackStructure(c.note)).toEqual(c.fallback);
    expect(detectRedFlags(c.note).redFlag).toBe(c.redFlag);
  });
  it.each(V.fallbackCases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    expect(fallbackStructure(c.note)).toEqual(c.expected);
  });
});

const E = (
  occurredAt: string,
  items: CompactEntry['items'],
  followUps: string[] = [],
  redFlag = false,
  authorName = 'Maya',
): CompactEntry => ({ occurredAt, authorName, items, followUps, redFlag });

const LOG: CompactEntry[] = [
  E('2026-11-23T08:00:00Z', [{ kind: 'meal', text: 'porridge', value: '' }]),
  E(
    '2026-11-23T09:10:00Z',
    [{ kind: 'med', text: 'blood-pressure tablets', value: '2' }],
    ['refill metformin by Friday'],
  ),
  E('2026-11-23T11:00:00Z', [{ kind: 'symptom', text: 'bit dizzy', value: '' }]),
  E(
    '2026-11-23T14:00:00Z',
    [{ kind: 'symptom', text: 'fainted briefly', value: '' }],
    [],
    true,
    'Leo',
  ),
  E('2026-11-24T08:30:00Z', [
    { kind: 'meal', text: 'toast', value: '' },
    { kind: 'vitals', text: 'BP', value: '130/85' },
  ]),
];

describe('F3 fallback handoff (6.8)', () => {
  it('builds the three parts from compacted lines, labelled "Made without AI"', () => {
    const h = fallbackHandoff(LOG, { timeZone: 'UTC' });
    expect(h.label).toBe('Made without AI');
    expect(h.sinceLastShift).toEqual([
      'Mon 11:00 SYMPTOM: bit dizzy [by Maya]',
      'Mon 14:00 SYMPTOM: fainted briefly [by Leo]',
      'Tue 08:30 MEAL: toast [by Maya]',
      'Tue 08:30 VITALS: BP (130/85) [by Maya]',
    ]);
    expect(h.watchFor).toEqual([
      'Mon 11:00 SYMPTOM: bit dizzy [by Maya]',
      'Mon 14:00 SYMPTOM: fainted briefly [by Leo]',
      'Mon 14:00 URGENT-FLAG: fainted briefly',
    ]);
    expect(h.toDo).toEqual(['Mon 09:10 TODO: refill metformin by Friday']);
    expect(h.text).toBe(
      [
        'Since last shift:',
        '- Mon 11:00 SYMPTOM: bit dizzy [by Maya]',
        '- Mon 14:00 SYMPTOM: fainted briefly [by Leo]',
        '- Tue 08:30 MEAL: toast [by Maya]',
        '- Tue 08:30 VITALS: BP (130/85) [by Maya]',
        'Watch for:',
        '- Mon 11:00 SYMPTOM: bit dizzy [by Maya]',
        '- Mon 14:00 SYMPTOM: fainted briefly [by Leo]',
        '- Mon 14:00 URGENT-FLAG: fainted briefly',
        'To do:',
        '- Mon 09:10 TODO: refill metformin by Friday',
      ].join('\n'),
    );
  });

  it('empty parts say "- Nothing noted"', () => {
    const h = fallbackHandoff(
      [E('2026-11-23T08:00:00Z', [{ kind: 'meal', text: 'soup', value: '' }])],
      {
        timeZone: 'UTC',
      },
    );
    expect(h.text).toBe(
      'Since last shift:\n- Mon 08:00 MEAL: soup [by Maya]\nWatch for:\n- Nothing noted\nTo do:\n- Nothing noted',
    );
    expect(fallbackHandoff([], { timeZone: 'UTC' }).text).toBe(
      'Since last shift:\n- Nothing noted\nWatch for:\n- Nothing noted\nTo do:\n- Nothing noted',
    );
  });

  it('respects the sinceHours window', () => {
    const h = fallbackHandoff(LOG, {
      timeZone: 'UTC',
      now: '2026-11-24T12:00:00Z',
      sinceHours: 12,
    });
    expect(h.sinceLastShift).toEqual([
      'Tue 08:30 MEAL: toast [by Maya]',
      'Tue 08:30 VITALS: BP (130/85) [by Maya]',
    ]);
    expect(h.watchFor).toEqual([]);
  });
});

describe('F9 fallback digest (6.8)', () => {
  it('counts per kind per day + follow-ups, labelled "Made without AI"', () => {
    const d = fallbackDigest(LOG, { timeZone: 'UTC' });
    expect(d.label).toBe(FALLBACK_LABEL);
    expect(d.days).toEqual([
      { date: '2026-11-23', weekday: 'Mon', counts: { med: 1, symptom: 2, meal: 1 } },
      { date: '2026-11-24', weekday: 'Tue', counts: { meal: 1, vitals: 1 } },
    ]);
    expect(Object.keys(d.days[0]?.counts ?? {})).toEqual(['med', 'symptom', 'meal']);
    expect(d.followUps).toEqual(['Mon 09:10 refill metformin by Friday']);
    expect(d.text).toBe(
      [
        'Entries per day:',
        '- Mon 2026-11-23: med 1, symptom 2, meal 1',
        '- Tue 2026-11-24: meal 1, vitals 1',
        'Follow-ups:',
        '- Mon 09:10 refill metformin by Friday',
      ].join('\n'),
    );
  });

  it('groups by local day in the given time zone', () => {
    const d = fallbackDigest(
      [E('2026-11-23T20:30:00Z', [{ kind: 'note', text: 'slept badly', value: '' }])],
      {
        timeZone: 'Asia/Karachi',
      },
    );
    expect(d.days).toEqual([{ date: '2026-11-24', weekday: 'Tue', counts: { note: 1 } }]);
  });

  it('empty log', () => {
    expect(fallbackDigest([], { timeZone: 'UTC' }).text).toBe(
      'Entries per day:\n- Nothing noted\nFollow-ups:\n- Nothing noted',
    );
  });
});
