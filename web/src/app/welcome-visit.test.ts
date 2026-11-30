import { describe, expect, it, vi } from 'vitest';
import type { Circle, Membership } from '../model';
import { demoOnly, markWelcomeShown, welcomeShownThisTab } from './welcome-visit';

const demo: Circle = {
  id: 'c-demo',
  name: 'Demo',
  recipientAlias: 'Grandpa Joe',
  createdBy: 'u1',
  demo: true,
  deleted: false,
};
const one: Membership[] = [{ circleId: 'c-demo', name: 'Demo', role: 'owner' }];

describe('demoOnly', () => {
  it('true only when the single circle is the loaded demo circle', () => {
    expect(demoOnly(one, demo, false)).toBe(true);
    expect(demoOnly(one, { ...demo, demo: false }, false)).toBe(false);
    expect(demoOnly(one, { ...demo, id: 'other' }, false)).toBe(false);
    expect(demoOnly(one, null, false)).toBe(false);
  });

  it('null while that circle is loading; false with no circle or with more than one', () => {
    expect(demoOnly(one, null, true)).toBeNull();
    expect(demoOnly([], null, false)).toBe(false);
    expect(demoOnly([...one, { circleId: 'c2', name: 'Mum', role: 'owner' }], demo, true)).toBe(
      false,
    );
  });
});

describe('welcome shown in this tab', () => {
  it('remembers per tab (sessionStorage)', () => {
    expect(welcomeShownThisTab()).toBe(false);
    markWelcomeShown();
    expect(welcomeShownThisTab()).toBe(true);
  });

  it('storage blocked: never bounces and does not throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(welcomeShownThisTab()).toBe(true);
    expect(() => {
      markWelcomeShown();
    }).not.toThrow();
  });
});

describe('known visitor (first visit gets the welcome site at once)', () => {
  it('is false until this browser has signed in once, then true', async () => {
    const { knownVisitor, markKnownVisitor } = await import('./welcome-visit');
    window.localStorage.removeItem('carerelay.visited.v1');
    expect(knownVisitor()).toBe(false);
    markKnownVisitor();
    expect(knownVisitor()).toBe(true);
    window.localStorage.removeItem('carerelay.visited.v1');
  });
});
