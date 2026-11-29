import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addLedgerRecord, listLedger } from '../../../ai/ledger';
import { DOWNLOAD_FAILED_REASON, downloadModel, getOnDeviceStatus } from '../../../ai/ondevice';
import {
  getSettings,
  PRIVATE_WORD_MAX_CHARS,
  PRIVATE_WORDS_MAX,
  updateSettings,
} from '../../../ai/settings';
import { getKeepOriginal } from '../../../app/prefs';
import type { DataCtx } from '../../../data/ctx';
import type { OnDeviceStatus } from '../../../model';
import { strings } from '../../../strings';
import { fakeCircleSession, TEST_UID } from '../../../test/fakeSession';
import { renderRoute } from '../../../test/renderRoute';
import { expectNoAxeViolations } from '../../components/test/axe';
import { at } from '../../components/test/fixtures';

vi.mock('../../../data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data')>()),
  listLocalInvites: vi.fn(() => []),
}));

vi.mock('../../../ai/ondevice', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../ai/ondevice')>()),
  getOnDeviceStatus: vi.fn(),
  subscribeOnDevice: vi.fn(() => () => undefined),
  downloadModel: vi.fn(),
}));

const m = strings.app.more;
const model = strings.components.model;
const ctx = { uid: TEST_UID, db: {} } as unknown as DataCtx;

async function openMore(path = '/more') {
  const view = await renderRoute(path, { session: fakeCircleSession({ ctx }) });
  await screen.findByRole('heading', { level: 1, name: strings.screens.more.title });
  return view;
}

const region = (name: string) => screen.getByRole('region', { name });

beforeEach(() => {
  vi.mocked(getOnDeviceStatus).mockResolvedValue({ state: 'downloadable' });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('More > AI privacy (F6)', () => {
  it('Smart is the default; Private only persists and disables cloud consent', async () => {
    const user = userEvent.setup();
    await openMore();
    const smart = screen.getByRole('radio', { name: new RegExp(`^${m.privacy.smart}`) });
    const priv = screen.getByRole('radio', { name: m.privacy.private });
    const ask = screen.getByRole('radio', { name: m.privacy.ask });
    const always = screen.getByRole('radio', { name: m.privacy.always });
    expect(smart).toBeChecked();
    expect(smart).toHaveAccessibleDescription(m.privacy.smartHint);
    expect(ask).toBeChecked();
    expect(always).toBeEnabled();

    await user.click(priv);
    expect(getSettings().mode).toBe('private');
    expect(priv).toBeChecked();
    expect(ask).toBeDisabled();
    expect(always).toBeDisabled();
    expect(screen.getByText(m.privacy.consentDisabled)).toBeInTheDocument();
    expect(screen.getAllByText(m.privacy.saved).length).toBeGreaterThan(0);

    await user.click(smart);
    expect(getSettings().mode).toBe('smart');
    await user.click(always);
    expect(getSettings().cloudConsent).toBe('always');
    expect(JSON.parse(localStorage.getItem('carerelay.privacy.v1') ?? '{}')).toMatchObject({
      mode: 'smart',
      cloudConsent: 'always',
    });
  });

  it('reflects settings already stored on this device', async () => {
    updateSettings({ mode: 'private', cloudConsent: 'always' });
    await openMore();
    expect(screen.getByRole('radio', { name: m.privacy.private })).toBeChecked();
    expect(screen.getByRole('radio', { name: m.privacy.always })).toBeChecked();
    expect(screen.getByRole('radio', { name: m.privacy.always })).toBeDisabled();
  });
});

describe('More > Private words', () => {
  const input = () => screen.getByRole('textbox', { name: m.words.inputLabel });
  const addButton = () => screen.getByRole('button', { name: m.words.add });

  it('adds and removes words, stored only in local settings', async () => {
    const user = userEvent.setup();
    await openMore();
    expect(screen.getByText(m.words.empty)).toBeInTheDocument();
    expect(screen.getByText(m.words.stored)).toBeInTheDocument();

    await user.type(input(), '  Elm Street  ');
    await user.click(addButton());
    expect(getSettings().privateWords).toEqual(['Elm Street']);
    const list = screen.getByRole('list', { name: m.words.listLabel });
    expect(within(list).getByText('Elm Street')).toBeInTheDocument();
    expect(input()).toHaveValue('');
    expect(screen.getByText(m.words.added('Elm Street'))).toBeInTheDocument();
    expect(screen.getByText(m.words.count(1, PRIVATE_WORDS_MAX))).toBeInTheDocument();

    await user.type(input(), 'Dr Khan{Enter}');
    expect(getSettings().privateWords).toEqual(['Elm Street', 'Dr Khan']);

    await user.click(screen.getByRole('button', { name: m.words.remove('Elm Street') }));
    expect(getSettings().privateWords).toEqual(['Dr Khan']);
    expect(screen.queryByText('Elm Street')).not.toBeInTheDocument();
    expect(input()).toHaveFocus();
  });

  it('explains empty, duplicate, too long and full', async () => {
    const user = userEvent.setup();
    updateSettings({ privateWords: ['Elm Street'] });
    await openMore();

    await user.click(addButton());
    expect(screen.getByText(m.words.errorEmpty)).toBeInTheDocument();
    expect(input()).toHaveAttribute('aria-invalid', 'true');

    await user.type(input(), 'elm street');
    expect(screen.queryByText(m.words.errorEmpty)).not.toBeInTheDocument();
    await user.click(addButton());
    expect(screen.getByText(m.words.errorDuplicate)).toBeInTheDocument();

    await user.clear(input());
    fireEvent.change(input(), { target: { value: 'x'.repeat(PRIVATE_WORD_MAX_CHARS + 1) } });
    await user.click(addButton());
    expect(screen.getByText(m.words.errorLong(PRIVATE_WORD_MAX_CHARS))).toBeInTheDocument();
    expect(getSettings().privateWords).toEqual(['Elm Street']);
  });

  it(`stops at ${PRIVATE_WORDS_MAX} words`, async () => {
    const user = userEvent.setup();
    updateSettings({ privateWords: Array.from({ length: PRIVATE_WORDS_MAX }, (_, i) => `w${i}`) });
    await openMore();
    await user.type(input(), 'one more{Enter}');
    expect(screen.getByText(m.words.errorFull(PRIVATE_WORDS_MAX))).toBeInTheDocument();
    expect(getSettings().privateWords).toHaveLength(PRIVATE_WORDS_MAX);
  });
});

describe('More > Keep my original note', () => {
  it('is an off-by-default switch stored on this device', async () => {
    const user = userEvent.setup();
    await openMore();
    const toggle = screen.getByRole('switch', { name: m.keepOriginal.label });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(toggle).toHaveAccessibleDescription(m.keepOriginal.hint);
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(getKeepOriginal()).toBe(true);
    await user.click(toggle);
    expect(getKeepOriginal()).toBe(false);
  });
});

describe('More > On-device AI (F8)', () => {
  it('calls downloadModel inside the click and shows live progress', async () => {
    let progress: ((n: number) => void) | undefined;
    let finish: ((s: OnDeviceStatus) => void) | undefined;
    vi.mocked(downloadModel).mockImplementation((onProgress) => {
      progress = onProgress;
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    await openMore();
    const button = await screen.findByRole('button', { name: model.download });
    expect(screen.getByText(model.sizeWarning, { exact: false })).toBeInTheDocument();

    fireEvent.click(button);
    // Synchronous: called in the same task as the tap (user activation).
    expect(downloadModel).toHaveBeenCalledTimes(1);

    const bar = screen.getByRole('progressbar', { name: model.progressLabel });
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    act(() => {
      progress?.(40);
    });
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText(model.downloading(40))).toBeInTheDocument();

    await act(async () => {
      finish?.({ state: 'available' });
      await Promise.resolve();
    });
    expect(screen.getByTestId('model-state')).toHaveTextContent(model.status.available);
  });

  it('shows why a download stopped', async () => {
    vi.mocked(downloadModel).mockResolvedValue({
      state: 'downloadable',
      reason: DOWNLOAD_FAILED_REASON,
    });
    await openMore();
    fireEvent.click(await screen.findByRole('button', { name: model.download }));
    expect(await screen.findByText(DOWNLOAD_FAILED_REASON)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(m.ondevice.failedTitle);
  });

  it('explains an unsupported device', async () => {
    vi.mocked(getOnDeviceStatus).mockResolvedValue({ state: 'unavailable' });
    await openMore();
    expect(await screen.findByText(model.unavailable)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: model.download })).not.toBeInTheDocument();
  });
});

describe('More > Privacy Ledger (F11)', () => {
  const t0 = new Date(2026, 10, 27, 9, 5).getTime();

  it('shows an empty state, kept only on this device', async () => {
    await openMore();
    const ledger = region(m.ledger.heading);
    expect(within(ledger).getByText(m.ledger.emptyTitle)).toBeInTheDocument();
    expect(within(ledger).getByText(m.ledger.local)).toBeInTheDocument();
    expect(within(ledger).queryByRole('button', { name: m.ledger.clear })).not.toBeInTheDocument();
  });

  it('lists records newest first, updates live, and clears after confirming', async () => {
    addLedgerRecord({
      at: t0,
      feature: 'structure',
      charsSent: 1234,
      redactions: 3,
      model: 'gemini-a',
    });
    addLedgerRecord({
      at: t0 + 60_000,
      feature: 'handoff',
      charsSent: 800,
      redactions: 2,
      model: 'gemini-b',
    });
    const user = userEvent.setup();
    await openMore();
    const ledger = region(m.ledger.heading);
    const list = within(ledger).getByRole('list', { name: m.ledger.listLabel });
    let rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(at(rows, 0)).toHaveTextContent(m.ledger.features.handoff);
    expect(at(rows, 0)).toHaveTextContent('gemini-b');
    expect(at(rows, 1)).toHaveTextContent('1,234');
    expect(at(rows, 1)).toHaveTextContent(m.ledger.features.structure);
    expect(within(ledger).getByText(m.ledger.summary(2, '2,034', '5'))).toBeInTheDocument();

    act(() => {
      addLedgerRecord({
        at: t0 + 120_000,
        feature: 'digest',
        charsSent: 50,
        redactions: 0,
        model: 'gemini-c',
      });
    });
    rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(at(rows, 0)).toHaveTextContent(m.ledger.features.digest);

    await user.click(within(ledger).getByRole('button', { name: m.ledger.clear }));
    const dialog = screen.getByRole('alertdialog', { name: m.ledger.clearTitle });
    await user.click(within(dialog).getByRole('button', { name: m.ledger.clearYes }));
    expect(listLedger()).toEqual([]);
    expect(within(ledger).getByText(m.ledger.emptyTitle)).toBeInTheDocument();
    expect(screen.getByText(m.ledger.cleared)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: m.ledger.heading })).toHaveFocus();
  });

  it('Cancel keeps the ledger', async () => {
    addLedgerRecord({ at: t0, feature: 'structure', charsSent: 10, redactions: 1, model: 'g' });
    const user = userEvent.setup();
    await openMore();
    await user.click(screen.getByRole('button', { name: m.ledger.clear }));
    await user.click(screen.getByRole('button', { name: m.ledger.clearNo }));
    expect(listLedger()).toHaveLength(1);
  });

  it('pages long ledgers', async () => {
    for (let i = 0; i < 25; i++) {
      addLedgerRecord({
        at: t0 + i,
        feature: 'structure',
        charsSent: i,
        redactions: 0,
        model: 'g',
      });
    }
    const user = userEvent.setup();
    await openMore();
    const list = screen.getByRole('list', { name: m.ledger.listLabel });
    expect(within(list).getAllByRole('listitem')).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: m.ledger.showMore(5) }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(25);
  });
});

describe('More > About and page structure', () => {
  it('shows version, how AI is used, the free-tier notice, not medical advice and licence', async () => {
    await openMore();
    const about = region(m.about.heading);
    expect(within(about).getByText(/Version 1\.0\.0/)).toBeInTheDocument();
    for (const line of m.about.how) expect(within(about).getByText(line)).toBeInTheDocument();
    for (const line of strings.components.privacy.freeTier)
      expect(within(about).getByText(line)).toBeInTheDocument();
    expect(within(about).getByText(strings.components.disclaimer)).toBeInTheDocument();
    expect(within(about).getByText(new RegExp(m.about.licence))).toBeInTheDocument();
    expect(within(about).getByText(new RegExp(m.about.builtWith))).toBeInTheDocument();
    // The public repository, opened in a new tab without access to this page.
    const repo = within(about).getByRole('link', { name: m.about.repo });
    expect(repo).toHaveAttribute('href', 'https://github.com/kinzhalmig31foxhound-oss/carerelay');
    expect(repo).toHaveAttribute('target', '_blank');
    expect(repo).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('has an anchor per section and an in-page nav', async () => {
    await openMore();
    for (const id of ['circle', 'privacy', 'ondevice', 'ledger', 'about']) {
      expect(document.getElementById(id)).not.toBeNull();
    }
    const nav = screen.getByRole('navigation', { name: m.onThisPage });
    expect(within(nav).getByRole('link', { name: m.sections.ledger })).toHaveAttribute(
      'href',
      '/more#ledger',
    );
  });

  describe('hash navigation', () => {
    const scrollIntoView = vi.fn();
    beforeEach(() => {
      Element.prototype.scrollIntoView = scrollIntoView;
    });
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    });

    it('/more#ledger scrolls to the ledger and focuses its heading', async () => {
      await openMore('/more#ledger');
      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 2, name: m.ledger.heading })).toHaveFocus();
      });
      expect(scrollIntoView.mock.contexts[0]).toBe(document.getElementById('ledger'));
    });

    it('in-page links move to the section', async () => {
      const user = userEvent.setup();
      await openMore();
      const nav = screen.getByRole('navigation', { name: m.onThisPage });
      await user.click(within(nav).getByRole('link', { name: m.sections.privacy }));
      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 2, name: m.sections.privacy })).toHaveFocus();
      });
    });
  });

  it('has no axe violations with content in every section', async () => {
    updateSettings({ privateWords: ['Elm Street'] });
    addLedgerRecord({
      at: Date.now(),
      feature: 'handoff',
      charsSent: 300,
      redactions: 2,
      model: 'g',
    });
    await openMore();
    await screen.findByRole('button', { name: model.download });
    await expectNoAxeViolations();
  });
});
