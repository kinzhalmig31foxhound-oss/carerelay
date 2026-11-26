import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from './test/renderRoute';
import { benchEnabled } from './routes';
import { strings } from './strings';

const s = strings.screens;

describe('routes (MASTER_GUIDE 11.1)', () => {
  it.each([
    ['/', s.log.title],
    ['/timeline', s.timeline.title],
    ['/handoff', s.handoff.title],
    ['/digest', s.digest.title],
    ['/scan', s.scan.title],
    ['/more', s.more.title],
    ['/onboarding', s.onboarding.title],
    ['/join/ABCDEFGHJK', s.join.title],
  ])('%s renders its screen heading', async (path, title) => {
    await renderRoute(path);
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });

  it('shell routes render inside the AppShell navigation', async () => {
    await renderRoute('/handoff');
    await screen.findByRole('heading', { level: 1, name: s.handoff.title });
    expect(screen.getByRole('navigation', { name: strings.shell.primaryNav })).toBeInTheDocument();
  });

  it('onboarding and join are full-screen (no AppShell nav)', async () => {
    await renderRoute('/onboarding');
    await screen.findByRole('heading', { level: 1, name: s.onboarding.title });
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('join shows the invite code as plain text, never as markup', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    await renderRoute(`/join/${encodeURIComponent(hostile)}`);
    expect(await screen.findByText(s.join.bodyWithCode(hostile))).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it('unknown paths show Not found inside the shell', async () => {
    await renderRoute('/nope');
    expect(
      await screen.findByRole('heading', { level: 1, name: s.notFound.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: s.notFound.backHome })).toHaveAttribute('href', '/');
  });

  it('/bench is not routed unless VITE_ENABLE_BENCH=1', async () => {
    expect(benchEnabled).toBe(false);
    await renderRoute('/bench');
    expect(
      await screen.findByRole('heading', { level: 1, name: s.notFound.title }),
    ).toBeInTheDocument();
  });
});
