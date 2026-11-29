import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ConsentRequest } from '../../model';
import { strings } from '../../strings';
import { ConsentSheet } from './ConsentSheet';
import { PrivacySheet } from './PrivacySheet';
import { expectNoAxeViolations } from './test/axe';
import { XSS } from './test/fixtures';

const p = strings.components.privacy;
const c = strings.components.consent;

describe('PrivacySheet (F6)', () => {
  it('cloud: shows where it ran, the model, the exact sent text, the free-tier notice and the ledger link', async () => {
    const user = userEvent.setup();
    const onOpenLedger = vi.fn();
    const onClose = vi.fn();
    const sent = `[PERSON_1] took 2 tablets.\nCall [PHONE_1] ${XSS}`;
    render(
      <PrivacySheet
        open
        source="cloud"
        sentText={sent}
        modelVersion="gemini-3.5-flash-lite"
        onClose={onClose}
        onOpenLedger={onOpenLedger}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: p.title });
    expect(within(dialog).getByText('Google Cloud, names hidden')).toBeInTheDocument();
    expect(within(dialog).getByText(p.where.cloud)).toBeInTheDocument();
    expect(within(dialog).getByText('gemini-3.5-flash-lite')).toBeInTheDocument();
    const region = within(dialog).getByRole('region', { name: p.sentRegion });
    expect(region.textContent).toBe(sent);
    expect(region.querySelector('img')).toBeNull();
    expect(region.querySelectorAll('mark')).toHaveLength(2);
    for (const line of p.freeTier) expect(within(dialog).getByText(line)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: p.ledger }));
    expect(onOpenLedger).toHaveBeenCalledTimes(1);
    await user.click(within(dialog).getByRole('button', { name: p.done }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('cloud without kept text explains it is no longer available', () => {
    render(
      <PrivacySheet
        open
        source="cloud"
        modelVersion="m"
        onClose={vi.fn()}
        onOpenLedger={vi.fn()}
      />,
    );
    expect(screen.getByText(p.sentUnavailable)).toBeInTheDocument();
  });

  it.each([
    ['on_device', 'On this device'],
    ['none', 'No AI'],
    ['seed', 'Demo data'],
  ] as const)('%s: no "what was sent" section', (source, chip) => {
    render(
      <PrivacySheet
        open
        source={source}
        modelVersion=""
        onClose={vi.fn()}
        onOpenLedger={vi.fn()}
      />,
    );
    expect(screen.getByText(chip)).toBeInTheDocument();
    expect(screen.getByText(p.where[source])).toBeInTheDocument();
    expect(screen.queryByText(p.sentHeading)).toBeNull();
    expect(screen.queryByText(new RegExp(`^${p.model}`))).toBeNull();
  });

  it('axe: no violations', async () => {
    render(
      <PrivacySheet
        open
        source="cloud"
        sentText="[PERSON_1] ate lunch"
        modelVersion="gemini-3.5-flash-lite"
        onClose={vi.fn()}
        onOpenLedger={vi.fn()}
      />,
    );
    await expectNoAxeViolations(document.body);
  });
});

describe('ConsentSheet (F6)', () => {
  const request: ConsentRequest = {
    feature: 'structure',
    redactedText: `[PERSON_1] took 2 BP tablets at 9. Call [PHONE_1]. ${XSS}`,
    redactions: 2,
  };

  it('M7: the digest consent says why the cloud is used, even where private AI is ready', () => {
    render(
      <ConsentSheet
        open
        request={{ ...request, feature: 'digest' }}
        onSend={vi.fn()}
        onPlain={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: c.title });
    expect(dialog).toHaveAccessibleDescription(c.intro.digest);
    expect(c.intro.digest).not.toMatch(/not available/i);
  });

  it('shows exactly the redacted text, the hidden count and the two choices', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const onPlain = vi.fn();
    render(
      <ConsentSheet open request={request} onSend={onSend} onPlain={onPlain} onClose={vi.fn()} />,
    );
    const dialog = screen.getByRole('dialog', { name: c.title });
    expect(dialog).toHaveAccessibleDescription(c.intro.structure);
    const region = within(dialog).getByRole('region', { name: c.previewRegion });
    expect(region.textContent).toBe(request.redactedText);
    expect(region.querySelector('img')).toBeNull();
    expect(screen.getByTestId('consent-hidden-count')).toHaveTextContent(
      '2 names or numbers are hidden.',
    );

    await user.click(within(dialog).getByRole('button', { name: 'Send with names hidden' }));
    expect(onSend).toHaveBeenCalledTimes(1);
    await user.click(within(dialog).getByRole('button', { name: 'Save as plain note' }));
    expect(onPlain).toHaveBeenCalledTimes(1);
  });

  it('Escape calls onClose; second button label can be overridden', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <ConsentSheet
        open
        request={{ ...request, redactions: 0 }}
        onSend={vi.fn()}
        onPlain={vi.fn()}
        onClose={onClose}
        plainLabel="Cancel"
      />,
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByTestId('consent-hidden-count')).toHaveTextContent(c.hidden(0));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders nothing without a request', () => {
    render(
      <ConsentSheet open request={null} onSend={vi.fn()} onPlain={vi.fn()} onClose={vi.fn()} />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('singular count copy', () => {
    expect(c.hidden(1)).toBe('1 name or number is hidden.');
  });

  it('axe: no violations', async () => {
    render(
      <ConsentSheet open request={request} onSend={vi.fn()} onPlain={vi.fn()} onClose={vi.fn()} />,
    );
    await expectNoAxeViolations(document.body);
  });
});
