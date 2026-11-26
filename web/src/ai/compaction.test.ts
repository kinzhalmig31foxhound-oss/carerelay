import { describe, expect, it } from 'vitest';
import compactionVectors from '../../../shared/test-vectors/compaction.json';
import {
  CLOUD_DIGEST_BUDGET_TOKENS,
  compact,
  estimateTokens,
  ON_DEVICE_BUDGET_TOKENS,
  ON_DEVICE_DIGEST_HOURS,
} from './compaction';
import type { CompactEntry, CompactOptions, CompactResult } from './types';

interface CompactionCase {
  id: string;
  entries: CompactEntry[];
  options: CompactOptions;
  expected: CompactResult;
}
const V = compactionVectors as unknown as { cases: CompactionCase[] };

describe('compaction vectors (shared/test-vectors/compaction.json)', () => {
  it('has at least 10 cases', () => {
    expect(V.cases.length).toBeGreaterThanOrEqual(10);
  });
  it.each(V.cases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    expect(compact(c.entries, c.options)).toEqual(c.expected);
  });
});

describe('compaction details', () => {
  it('estimate = ceil(chars / 4)', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
  });
  it('6.5 budgets and 48 h window constants', () => {
    expect(ON_DEVICE_BUDGET_TOKENS).toBe(3000);
    expect(CLOUD_DIGEST_BUDGET_TOKENS).toBe(20000);
    expect(ON_DEVICE_DIGEST_HOURS).toBe(48);
  });
  it('accepts Date and epoch-ms times', () => {
    const base = { authorName: '', followUps: [], redFlag: false };
    const r = compact(
      [
        {
          ...base,
          occurredAt: Date.UTC(2026, 10, 23, 9, 0),
          items: [{ kind: 'meal', text: 'b', value: '' }],
        },
        {
          ...base,
          occurredAt: new Date('2026-11-23T08:00:00Z'),
          items: [{ kind: 'meal', text: 'a', value: '' }],
        },
      ],
      { timeZone: 'UTC' },
    );
    expect(r.lines).toEqual(['Mon 08:00 MEAL: a', 'Mon 09:00 MEAL: b']);
  });
  it('a budget smaller than any line drops everything', () => {
    const r = compact(
      [
        {
          occurredAt: '2026-11-23T08:00:00Z',
          authorName: '',
          followUps: [],
          redFlag: false,
          items: [{ kind: 'meal', text: 'toast', value: '' }],
        },
      ],
      { timeZone: 'UTC', budgetTokens: 1 },
    );
    expect(r).toEqual({ lines: [], text: '', estimatedTokens: 0, droppedLines: 1 });
  });
  it('rejects invalid times', () => {
    expect(() =>
      compact(
        [{ occurredAt: 'not a date', authorName: '', followUps: [], redFlag: false, items: [] }],
        { timeZone: 'UTC' },
      ),
    ).toThrow(/invalid time/);
  });
});
