import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import flags from '../../../../shared/safety/red-flags.json';
import { strings } from '../../strings';
import { FilterChips } from './FilterChips';
import { ModelStatusCard } from './ModelStatusCard';
import { RedFlagBanner } from './RedFlagBanner';
import { expectNoAxeViolations } from './test/axe';

const m = strings.components.model;

describe('RedFlagBanner (F7)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the banner text from red-flags.json and matched phrases as an alert', () => {
    render(<RedFlagBanner matched={['chest pain', 'fainted']} onDismiss={vi.fn()} />);
    expect(flags.banner.text).toBe(
      'This may be an emergency. If someone is in danger, call your local emergency number now (Pakistan 1122 / 115, US 911, UK 999).',
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(flags.banner.text);
    expect(alert).toHaveTextContent('Words noticed: chest pain, fainted');
  });

  it('"I understand" is enabled only after 5 s with a visible countdown', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<RedFlagBanner onDismiss={onDismiss} />);
    const button = screen.getByRole('button', { name: 'I understand (5)' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(button);
    expect(onDismiss).not.toHaveBeenCalled();

    for (let i = 0; i < 4; i++) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect(screen.getByRole('button', { name: 'I understand (1)' })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    const ready = screen.getByRole('button', { name: 'I understand' });
    expect(ready).not.toHaveAttribute('aria-disabled');
    fireEvent.click(ready);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('never auto-dismisses and shows no button without onDismiss', () => {
    vi.useFakeTimers();
    render(<RedFlagBanner />);
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('axe: no violations', async () => {
    const { container } = render(
      <main>
        <h1>Log</h1>
        <RedFlagBanner matched={['chest pain']} onDismiss={vi.fn()} />
      </main>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('ModelStatusCard (F8)', () => {
  it('available', () => {
    render(
      <ModelStatusCard status={{ state: 'available' }} onDownload={vi.fn()} privacyMode="smart" />,
    );
    expect(screen.getByRole('heading', { name: m.title })).toBeInTheDocument();
    expect(screen.getByTestId('model-state')).toHaveTextContent(m.status.available);
    expect(screen.getByText(m.available)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('downloadable: size + Wi-Fi warning and the download button', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    const { rerender } = render(
      <ModelStatusCard
        status={{ state: 'downloadable' }}
        onDownload={onDownload}
        privacyMode="smart"
      />,
    );
    expect(screen.getByText(new RegExp(m.sizeWarning.replace(/[.]/g, '\\.')))).toHaveTextContent(
      m.meanwhileSmart,
    );
    await user.click(screen.getByRole('button', { name: 'Download private AI model' }));
    expect(onDownload).toHaveBeenCalledTimes(1);
    rerender(
      <ModelStatusCard
        status={{ state: 'downloadable' }}
        onDownload={onDownload}
        privacyMode="private"
      />,
    );
    expect(screen.getByText(new RegExp(m.meanwhilePrivate))).toBeInTheDocument();
  });

  it('downloading: progressbar with aria-valuenow; announcements only at 25% steps', () => {
    const { rerender } = render(
      <ModelStatusCard
        status={{ state: 'downloading', progress: 12 }}
        onDownload={vi.fn()}
        privacyMode="smart"
      />,
    );
    const bar = screen.getByRole('progressbar', { name: m.progressLabel });
    expect(bar).toHaveAttribute('aria-valuenow', '12');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByText(m.downloading(12))).toBeInTheDocument();
    expect(screen.getByTestId('model-announcement')).toHaveTextContent('');

    rerender(
      <ModelStatusCard
        status={{ state: 'downloading', progress: 51.6 }}
        onDownload={vi.fn()}
        privacyMode="smart"
      />,
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '52');
    expect(screen.getByTestId('model-announcement')).toHaveTextContent('Download 50% done.');
    rerender(
      <ModelStatusCard
        status={{ state: 'downloading', progress: 140 }}
        onDownload={vi.fn()}
        privacyMode="smart"
      />,
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByTestId('model-announcement')).toHaveTextContent('Download 100% done.');
  });

  it('unavailable: the guide copy plus the reason', () => {
    render(
      <ModelStatusCard
        status={{ state: 'unavailable', reason: 'Not enough disk space.' }}
        onDownload={vi.fn()}
        privacyMode="smart"
      />,
    );
    expect(
      screen.getByText(
        "This device can't run private AI. CareRelay will use Google Cloud with names hidden, or plain notes in Private mode.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Not enough disk space.')).toBeInTheDocument();
    expect(screen.getByTestId('model-state')).toHaveTextContent(m.status.unavailable);
  });

  it.each([
    { state: 'available' as const },
    { state: 'downloadable' as const },
    { state: 'downloading' as const, progress: 40 },
    { state: 'unavailable' as const, reason: 'r' },
  ])('axe: $state has no violations', async (status) => {
    // One card per page in the app (its labelled section must be a unique landmark).
    const { container } = render(
      <main>
        <h1>More</h1>
        <ModelStatusCard status={status} onDownload={vi.fn()} privacyMode="smart" />
      </main>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('FilterChips (F2)', () => {
  it('nine toggle buttons in a labelled group; one pressed; icon + text', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FilterChips value="all" onChange={onChange} />);
    const group = screen.getByRole('group', { name: 'Filter notes' });
    const buttons = Array.from(group.querySelectorAll('button'));
    expect(buttons.map((b) => b.textContent)).toEqual([
      'All',
      'Meds',
      'Symptoms',
      'Meals',
      'Mood',
      'Vitals',
      'Activity',
      'Notes',
      'Follow-ups',
    ]);
    for (const b of buttons) expect(b.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'All', pressed: true })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(8);
    await user.click(screen.getByRole('button', { name: 'Follow-ups' }));
    expect(onChange).toHaveBeenCalledWith('followups');
  });

  it('axe: no violations', async () => {
    const { container } = render(
      <main>
        <h1>Timeline</h1>
        <FilterChips value="med" onChange={vi.fn()} />
      </main>,
    );
    await expectNoAxeViolations(container);
  });
});
