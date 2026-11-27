import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { strings } from '../../strings';
import { Avatar, OwnerBadge } from './Avatar';
import { Banner, DemoBanner, Disclaimer, OfflineBanner } from './Banner';
import { Button } from './Button';
import { DayHeader } from './DayHeader';
import { EmptyState } from './EmptyState';
import { SelectField, TextAreaField, TextField } from './Field';
import { KindIcon } from './KindIcon';
import { KIND_ORDER } from './kinds';
import { AiModeChip, SourceChip, type ChipSource } from './SourceChip';
import { expectNoAxeViolations } from './test/axe';

const c = strings.components;

describe('Button', () => {
  it('renders variants with a 44px target and calls onClick', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <>
        <Button onClick={onClick}>Save note</Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="ghost">More</Button>
        <Button variant="danger">Delete</Button>
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    for (const b of screen.getAllByRole('button')) {
      expect(b).toHaveClass('min-h-11', 'min-w-11');
      expect(b).toHaveAttribute('type', 'button');
    }
  });

  it('loading: keeps its accessible name, is busy, and ignores clicks', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save note
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save note' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('disabled buttons do not fire', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('SourceChip (F6 variants: icon + text, never colour only)', () => {
  const cases: [ChipSource, string][] = [
    ['on_device', 'On this device'],
    ['cloud', 'Google Cloud · names hidden'],
    ['none', 'No AI'],
    ['seed', 'Demo data'],
    ['offline', 'Offline'],
    ['syncing', 'Waiting to sync'],
    ['organizing', 'Organizing…'],
  ];

  it.each(cases)('%s shows "%s" with an icon', (source, text) => {
    const { container } = render(<SourceChip source={source} />);
    expect(screen.getByText(text)).toBeInTheDocument();
    const chip = container.querySelector(`[data-source="${source}"]`);
    if (!chip) throw new Error('chip not rendered');
    const hasIcon =
      chip.querySelector('svg') !== null ||
      chip.querySelector('[data-testid="chip-dots"]') !== null;
    expect(hasIcon).toBe(true);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is a labelled 44px button that opens the privacy sheet when clickable', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<SourceChip source="cloud" onClick={onClick} />);
    const button = screen.getByRole('button', {
      name: 'Google Cloud · names hidden. Where was this made?',
    });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).toHaveClass('min-h-11');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('AI mode chip shows the current routing in words', () => {
    render(
      <>
        <AiModeChip mode="on_device" />
        <AiModeChip mode="cloud" />
        <AiModeChip mode="none" />
      </>,
    );
    expect(screen.getByText(c.aiMode.on_device)).toBeInTheDocument();
    expect(screen.getByText(c.aiMode.cloud)).toBeInTheDocument();
    expect(screen.getByText(c.aiMode.none)).toBeInTheDocument();
  });
});

describe('Banner family', () => {
  it('danger is an alert, offline is a status, demo/disclaimer have the guide copy', () => {
    render(
      <>
        <Banner tone="danger">Danger text</Banner>
        <OfflineBanner />
        <DemoBanner />
        <Disclaimer />
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Danger text');
    expect(screen.getByRole('status')).toHaveTextContent('Offline — changes will sync');
    expect(screen.getByText('Demo data is fictional.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'AI can make mistakes. CareRelay is not medical advice. Check with a clinician or pharmacist.',
      ),
    ).toBeInTheDocument();
  });

  it('dismiss button is labelled and calls back', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(
      <Banner tone="info" onDismiss={onDismiss}>
        Info
      </Banner>,
    );
    await user.click(screen.getByRole('button', { name: c.dismiss }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('Avatar / OwnerBadge / KindIcon / DayHeader / EmptyState / fields', () => {
  it('two members with the same name get colours from their uid, not the name', () => {
    const { container } = render(
      <>
        <Avatar uid="u1" name="Alice" />
        <Avatar uid="u4" name="Alice" />
      </>,
    );
    const [a, b] = Array.from(container.querySelectorAll('[data-avatar-uid]'));
    expect(a?.textContent).toBe('A');
    expect(b?.textContent).toBe('A');
    expect(a?.className).not.toBe(b?.className);
    expect(a).toHaveAttribute('aria-hidden', 'true');
  });

  it('labelled avatar is announced as an image', () => {
    render(<Avatar uid="u1" name="Maya" label="Maya" />);
    expect(screen.getByRole('img', { name: 'Maya' })).toHaveTextContent('M');
  });

  it('owner badge is icon + text', () => {
    const { container } = render(<OwnerBadge />);
    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('kind icons exist for every kind, with optional label', () => {
    const { container } = render(
      <>
        {KIND_ORDER.map((k) => (
          <KindIcon key={k} kind={k} withLabel />
        ))}
      </>,
    );
    expect(container.querySelectorAll('svg[data-kind]')).toHaveLength(7);
    for (const label of Object.values(c.kinds)) expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('day header and empty state', () => {
    render(
      <>
        <DayHeader label="Today" count={3} />
        <EmptyState title="Your circle’s notes will appear here." body="Try an example." />
      </>,
    );
    expect(screen.getByRole('heading', { level: 2, name: /Today/ })).toHaveTextContent('3 notes');
    expect(
      screen.getByRole('heading', { name: 'Your circle’s notes will appear here.' }),
    ).toBeInTheDocument();
  });

  it('fields are labelled and expose hint/error/count', () => {
    render(
      <>
        <TextField
          label="Name"
          hint="1-40 characters"
          error="Type a name."
          count={{ value: 41, max: 40 }}
        />
        <TextAreaField label="Note" />
        <SelectField label="Kind">
          <option value="med">Medicine</option>
        </SelectField>
      </>,
    );
    const name = screen.getByLabelText('Name');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('1-40 characters Type a name. 41 / 40');
    expect(screen.getByLabelText('Note').tagName).toBe('TEXTAREA');
    expect(screen.getByLabelText('Kind').tagName).toBe('SELECT');
  });

  it('axe: no violations across primitives', async () => {
    const { container } = render(
      <main>
        <h1>Primitives</h1>
        <Button>Save note</Button>
        <Button loading>Saving</Button>
        <SourceChip source="on_device" onClick={() => undefined} />
        <SourceChip source="organizing" />
        <AiModeChip mode="cloud" />
        <OfflineBanner />
        <DemoBanner />
        <Banner tone="warning" title="Check the label" onDismiss={() => undefined}>
          CareRelay can misread text.
        </Banner>
        <Disclaimer />
        <Avatar uid="u1" name="Maya" />
        <OwnerBadge />
        <DayHeader label="Yesterday" count={1} />
        <EmptyState title="Nothing yet" body="Your notes will appear here." />
        <TextField label="Name" hint="Hint" error="Error" count={{ value: 3, max: 40 }} />
        <SelectField label="Kind">
          <option value="med">Medicine</option>
        </SelectField>
      </main>,
    );
    await expectNoAxeViolations(container);
  });
});
