/**
 * Who sees the welcome site when they open the link.
 *
 * A visitor who has only tried the demo is still a visitor: opening the link again (a new tab or
 * browser session) shows the welcome site, with "Continue the demo" instead of starting over.
 * People with a real circle go straight to it (that is what the installed app opens every day).
 * Once the welcome site has been shown in this tab, the app stays where it is: reloads and Back
 * inside the app do not bounce to it again.
 */
import type { Circle, Membership } from '../model';

const KEY = 'cr.welcomeShown';

/** true when the only circle is the user's demo circle (null while that circle is still loading). */
export function demoOnly(
  memberships: readonly Membership[],
  circle: Circle | null,
  circleLoading: boolean,
): boolean | null {
  if (memberships.length !== 1) return false;
  if (circleLoading) return null;
  return circle !== null && circle.demo && circle.id === memberships[0]?.circleId;
}

export function welcomeShownThisTab(): boolean {
  try {
    return window.sessionStorage.getItem(KEY) === '1';
  } catch {
    // Storage blocked: never bounce (the app keeps working as before).
    return true;
  }
}

export function markWelcomeShown(): void {
  try {
    window.sessionStorage.setItem(KEY, '1');
  } catch {
    // Storage blocked: nothing to remember.
  }
}
