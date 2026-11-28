import { describe, expect, it } from 'vitest';
import { makeMember } from '../../components/test/fixtures';
import {
  checkPrivateWord,
  findSameNameWarnings,
  formatDateTime,
  groupCode,
  isSectionId,
  joinLink,
  sortMembers,
  spellCode,
} from './helpers';

const limits = { maxWords: 3, maxChars: 10 };

describe('More helpers', () => {
  it('groups and spells invite codes', () => {
    expect(groupCode('ABCDEFGHJK')).toBe('ABCDE FGHJK');
    expect(spellCode('ABCDEFGHJK')).toBe('A B C D E, F G H J K');
    expect(spellCode('2345678923')).toBe('2 3 4 5 6, 7 8 9 2 3');
  });

  it('builds the join link from the origin', () => {
    expect(joinLink('ABCDEFGHJK', 'https://carerelay.example')).toBe(
      'https://carerelay.example/join/ABCDEFGHJK',
    );
  });

  it('formats expiry as weekday, day, month and 24 h time', () => {
    expect(formatDateTime(new Date(2026, 11, 5, 14, 29))).toBe('Sat 5 Dec, 14:29');
  });

  it('knows the section anchors', () => {
    expect(['circle', 'privacy', 'ondevice', 'ledger', 'about'].every(isSectionId)).toBe(true);
    expect(isSectionId('account')).toBe(false);
  });

  it('sorts the owner first, then by join date, pending joins last', () => {
    const owner = makeMember({ uid: 'o', role: 'owner', joinedAt: new Date(2026, 10, 27) });
    const early = makeMember({ uid: 'a', joinedAt: new Date(2026, 10, 20) });
    const pending = makeMember({ uid: 'b', joinedAt: null });
    expect(sortMembers([pending, early, owner]).map((m) => m.uid)).toEqual(['o', 'a', 'b']);
  });

  it('flags later members whose normalised name matches an earlier one (contract 7a)', () => {
    const alice = makeMember({ uid: 'a', displayName: 'Alice', joinedAt: new Date(2026, 10, 20) });
    const copy = makeMember({
      uid: 'b',
      displayName: ' ALI​CE ',
      joinedAt: new Date(2026, 10, 26),
    });
    const other = makeMember({ uid: 'c', displayName: 'Leo' });
    const warnings = findSameNameWarnings([copy, other, alice]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.newcomer.uid).toBe('b');
    expect(warnings[0]?.existing.displayName).toBe('Alice');
  });

  it('checks private words like cleanPrivateWords does', () => {
    expect(checkPrivateWord('   ', [], limits)).toBe('empty');
    expect(checkPrivateWord('x'.repeat(11), [], limits)).toBe('long');
    expect(checkPrivateWord(' ELM ', ['elm'], limits)).toBe('duplicate');
    expect(checkPrivateWord('new', ['a', 'b', 'c'], limits)).toBe('full');
    expect(checkPrivateWord('Elm Street', ['a'], limits)).toBeNull();
  });
});
