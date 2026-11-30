import { describe, expect, it } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../../test/renderRoute';
import { setViewportWidth } from '../../test/viewport';
import { strings } from '../../strings';
import { fakeSession } from '../../test/fakeSession';

const navLabels = [strings.nav.log, strings.nav.timeline, strings.nav.handoff, strings.nav.more];

function mainNav() {
  return screen.getByRole('navigation', { name: strings.shell.primaryNav });
}

describe('AppShell (MASTER_GUIDE 9.5)', () => {
  it('compact (<600): header + bottom tab bar with Log, Timeline, Handoff, More', async () => {
    setViewportWidth(375);
    const { container } = await renderRoute('/');
    await screen.findByRole('heading', { level: 1, name: strings.screens.log.title });

    expect(container.querySelector('.cr-shell')).toHaveAttribute('data-layout', 'compact');
    const nav = mainNav();
    expect(nav).toHaveClass('cr-tabbar');
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(navLabels);
    expect(within(nav).getByRole('link', { name: strings.nav.log })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('medium (600-1023): navigation rail, single content column', async () => {
    setViewportWidth(800);
    const { container } = await renderRoute('/timeline');
    await screen.findByRole('heading', { level: 1, name: strings.screens.timeline.title });

    expect(container.querySelector('.cr-shell')).toHaveAttribute('data-layout', 'medium');
    expect(mainNav()).toHaveClass('cr-rail');
    expect(screen.queryByRole('region', { name: strings.shell.listPaneLabel })).toBeNull();
    expect(screen.getByText(strings.screens.timeline.body)).toBeInTheDocument();
  });

  it('expanded (>=1024): rail + two panes (timeline list | detail)', async () => {
    setViewportWidth(1280);
    const { container } = await renderRoute('/timeline');
    await screen.findByRole('heading', { level: 1, name: strings.screens.timeline.title });

    expect(container.querySelector('.cr-shell')).toHaveAttribute('data-layout', 'expanded');
    expect(mainNav()).toHaveClass('cr-rail');
    const listPane = screen.getByRole('region', { name: strings.shell.listPaneLabel });
    expect(await within(listPane).findByText(strings.screens.timeline.body)).toBeInTheDocument();
    expect(screen.getByText(strings.screens.timeline.detailPlaceholder)).toBeInTheDocument();
  });

  it('switches layout live when the viewport crosses a breakpoint', async () => {
    setViewportWidth(375);
    const { container } = await renderRoute('/');
    await screen.findByRole('heading', { level: 1, name: strings.screens.log.title });
    act(() => {
      setViewportWidth(700);
    });
    expect(container.querySelector('.cr-shell')).toHaveAttribute('data-layout', 'medium');
    expect(mainNav()).toHaveClass('cr-rail');
  });

  it('navigates via the tab bar and moves focus to the new screen heading', async () => {
    // Deterministic under full-suite load: (1) the lazy Handoff chunk is loaded before the click,
    // so route resolution never races a cold module transform against the findBy timeout;
    // (2) focus and document.title are set in effects that run after the heading is in the DOM,
    // so they are awaited instead of asserted in the same tick.
    await import('../screens/Handoff');
    const user = userEvent.setup();
    setViewportWidth(375);
    const { router } = await renderRoute('/');
    await screen.findByRole('heading', { level: 1, name: strings.screens.log.title });

    await user.click(within(mainNav()).getByRole('link', { name: strings.nav.handoff }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/handoff');
    });
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: strings.screens.handoff.title,
    });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    await waitFor(() => {
      expect(document.title).toBe(`${strings.screens.handoff.title} · ${strings.appName}`);
    });
    expect(within(mainNav()).getByRole('link', { name: strings.nav.handoff })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('has a skip link to the main landmark', async () => {
    await renderRoute('/');
    await screen.findByRole('heading', { level: 1, name: strings.screens.log.title });
    expect(screen.getByRole('link', { name: strings.shell.skipToContent })).toHaveAttribute(
      'href',
      '#main',
    );
  });

  it('touch targets: nav links and header buttons carry the 44px min-size classes', async () => {
    await renderRoute('/');
    await screen.findByRole('heading', { level: 1, name: strings.screens.log.title });
    for (const link of within(mainNav()).getAllByRole('link')) {
      expect(link).toHaveClass('cr-nav-link');
    }
    for (const button of within(screen.getByRole('banner')).getAllByRole('button')) {
      expect(button).toHaveClass('cr-touch');
    }
  });
});

describe('first visit while signing in (30 Nov)', () => {
  it('a first-time visitor sees the welcome site at once, not "Loading"', async () => {
    window.localStorage.removeItem('carerelay.visited.v1');
    const { router } = await renderRoute('/', { session: fakeSession({ booting: true, ctx: null }) });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/onboarding');
    });
    expect(screen.queryByText(strings.loading)).toBeNull();
  });

  it('a returning visitor keeps the short loading screen (then goes to their circle)', async () => {
    window.localStorage.setItem('carerelay.visited.v1', '1');
    const { router } = await renderRoute('/', { session: fakeSession({ booting: true, ctx: null }) });
    expect(await screen.findByText(strings.loading)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    window.localStorage.removeItem('carerelay.visited.v1');
  });
});
