import { describe, expect, it, vi } from 'vitest';
import type { LedgerRecord } from '../model';
import {
  addLedgerRecord,
  cleanRecord,
  clearLedger,
  LEDGER_KEY,
  LEDGER_MAX,
  listLedger,
  subscribeLedger,
} from './ledger';

// localStorage is cleared after every test by src/test/setup.ts.

const rec = (at: number, over: Partial<LedgerRecord> = {}): LedgerRecord => ({
  at,
  feature: 'structure',
  charsSent: 120,
  redactions: 3,
  model: 'gemini-3.5-flash-lite',
  ...over,
});

describe('Privacy Ledger (F11), local only', () => {
  it('add + list (newest first) + clear', () => {
    addLedgerRecord(rec(1));
    addLedgerRecord(rec(2, { feature: 'digest', model: 'gemini-3.8-flash' }));
    expect(listLedger().map((r) => r.at)).toEqual([2, 1]);
    expect(listLedger()[0]).toEqual(rec(2, { feature: 'digest', model: 'gemini-3.8-flash' }));
    clearLedger();
    expect(listLedger()).toEqual([]);
    expect(localStorage.getItem(LEDGER_KEY)).toBeNull();
  });

  it(`keeps only the newest ${String(LEDGER_MAX)} records`, () => {
    for (let i = 0; i < LEDGER_MAX + 25; i++) addLedgerRecord(rec(i));
    const list = listLedger();
    expect(list).toHaveLength(LEDGER_MAX);
    expect(list[0]?.at).toBe(LEDGER_MAX + 24);
    expect(list.at(-1)?.at).toBe(25);
  });

  it('never stores extra fields such as note text', () => {
    addLedgerRecord({ ...rec(1), text: 'Grandpa Joe took 2 tablets' } as LedgerRecord);
    expect(localStorage.getItem(LEDGER_KEY)).not.toContain('Grandpa');
    expect(listLedger()[0]).toEqual(rec(1));
  });

  it('invalid records are ignored; corrupt storage reads as empty', () => {
    addLedgerRecord(rec(1, { feature: 'label' as LedgerRecord['feature'] }));
    addLedgerRecord(rec(1, { charsSent: -1 }));
    addLedgerRecord(rec(1, { redactions: 1.5 }));
    expect(listLedger()).toEqual([]);
    expect(cleanRecord(null)).toBeNull();
    expect(cleanRecord({ ...rec(1), model: 'm'.repeat(200) })?.model).toHaveLength(80);
    localStorage.setItem(LEDGER_KEY, '{oops');
    expect(listLedger()).toEqual([]);
    localStorage.setItem(LEDGER_KEY, JSON.stringify([rec(5), { at: 'x' }, 7]));
    expect(listLedger()).toEqual([rec(5)]);
  });

  it('notifies subscribers', () => {
    const fn = vi.fn();
    const off = subscribeLedger(fn);
    addLedgerRecord(rec(1));
    clearLedger();
    expect(fn).toHaveBeenCalledTimes(2);
    off();
    addLedgerRecord(rec(2));
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
