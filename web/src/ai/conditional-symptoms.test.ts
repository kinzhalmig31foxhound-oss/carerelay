import { describe, expect, it } from 'vitest';
import { guardConditionalSymptoms, splitConditional, stem } from './conditional-symptoms';
import { validateCareEntry } from './validate';
import type { CareItem } from './types';

const BP_NOTE =
  'Maya gave Grandpa Joe 2 BP tablets at 9. Call the clinic (555) 010-4477 if he feels dizzy.';

describe('M3: symptoms written only as a condition are not symptoms', () => {
  it('stems dizzy and dizziness the same way', () => {
    expect(stem('dizzy')).toBe(stem('dizziness'));
    expect(stem('vomiting')).toBe('vomit');
  });

  it('splits the conditional part from the facts', () => {
    const { conditional, facts } = splitConditional(BP_NOTE);
    expect(conditional).toContain('if he feels dizzy');
    expect(facts).not.toContain('dizzy');
    expect(facts).toContain('BP tablets');
  });

  it('drops the symptom when a follow-up already covers it (the 29 Nov cloud result)', () => {
    const raw = JSON.stringify({
      items: [
        { kind: 'med', text: 'Given BP tablets', value: '2 tablets' },
        { kind: 'symptom', text: 'Dizzy feeling', value: '' },
      ],
      followUps: ['Call the clinic [PHONE_1] if he feels dizzy'],
      mentionsUrgentSymptom: false,
    });
    const r = validateCareEntry(raw, BP_NOTE);
    expect(r.parseOk).toBe(true);
    if (!r.parseOk) return;
    expect(r.value.items).toEqual([{ kind: 'med', text: 'Given BP tablets', value: '2 tablets' }]);
    expect(r.value.followUps).toHaveLength(1);
  });

  it('turns it into a "Watch for" note when no follow-up covers it', () => {
    const items: CareItem[] = [{ kind: 'symptom', text: 'Vomiting', value: '' }];
    expect(guardConditionalSymptoms(items, [], 'Ate soup. In case of vomiting give water')).toEqual(
      [{ kind: 'note', text: 'Watch for: Vomiting', value: '' }],
    );
  });

  it('keeps a symptom that is also written as a fact', () => {
    const items: CareItem[] = [{ kind: 'symptom', text: 'Dizzy', value: '' }];
    const note = 'He was dizzy after lunch. Call the clinic if he feels dizzy again.';
    expect(guardConditionalSymptoms(items, ['Call the clinic if dizzy again'], note)).toEqual(items);
  });

  it('leaves notes without a condition untouched', () => {
    const items: CareItem[] = [{ kind: 'symptom', text: 'Bit dizzy after tablets', value: '' }];
    expect(guardConditionalSymptoms(items, [], 'Bit dizzy after tablets')).toEqual(items);
  });

  it('never leaves an entry without items', () => {
    const raw = JSON.stringify({
      items: [{ kind: 'symptom', text: 'Dizzy', value: '' }],
      followUps: ['Call the clinic if he feels dizzy'],
      mentionsUrgentSymptom: false,
    });
    const r = validateCareEntry(raw, 'Call the clinic if he feels dizzy');
    expect(r.parseOk && r.value.items).toEqual([
      { kind: 'note', text: 'Call the clinic if he feels dizzy', value: '' },
    ]);
  });
});
