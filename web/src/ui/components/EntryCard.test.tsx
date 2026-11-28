import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { strings } from '../../strings';
import { EntryCard, EntrySkeleton } from './EntryCard';
import { expectNoAxeViolations } from './test/axe';
import { at, makeEntry, makeMember, XSS } from './test/fixtures';

const e = strings.components.entry;

describe('EntryCard (10.3)', () => {
  it('shows time, author, items with kind + value, to-dos and the source chip', () => {
    render(<EntryCard entry={makeEntry()} author={makeMember()} canEdit={false} />);
    const card = screen.getByRole('article', { name: /^09:10\W+Leo$/ });
    expect(within(card).getByText('09:10').tagName).toBe('TIME');
    const items = within(card).getByRole('list', { name: e.itemsLabel });
    const rows = within(items).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Medicine: Blood-pressure tablets, 2');
    expect(rows[1]).toHaveTextContent('Meal: Lunch, half');
    expect(rows[2]).toHaveTextContent('Symptom: Dizzy after tablets');
    const todos = within(card).getByRole('list', { name: e.followUpsLabel });
    expect(todos).toHaveTextContent('To do: Refill metformin by Friday');
    expect(within(card).getByText('On this device')).toBeInTheDocument();
    expect(within(card).queryByText(e.redFlag)).toBeNull();
    expect(within(card).queryByText('Owner')).toBeNull();
    expect(within(card).queryByRole('button')).toBeNull();
  });

  it('owner badge comes from the member role, not the name', () => {
    render(
      <>
        <EntryCard
          entry={makeEntry({ id: 'a', authorUid: 'o', authorName: 'Owner' })}
          author={makeMember({ uid: 'o', displayName: 'Maya', role: 'owner' })}
          canEdit={false}
        />
        <EntryCard
          entry={makeEntry({ id: 'b', authorUid: 'x', authorName: 'Owner' })}
          author={makeMember({ uid: 'x', displayName: 'Owner', role: 'member' })}
          canEdit={false}
        />
      </>,
    );
    const cards = screen.getAllByRole('article');
    const first = at(cards, 0);
    const second = at(cards, 1);
    expect(within(first).getByText('Maya')).toBeInTheDocument();
    expect(within(first).getAllByText('Owner')).toHaveLength(1);
    // Member literally named "Owner": name shown, no badge.
    expect(within(second).getAllByText('Owner')).toHaveLength(1);
    expect(within(second).getByText('Owner').className).toContain('font-bold');
  });

  it('name collision adds "(joined 26 Nov)"; former members are marked', () => {
    render(
      <>
        <EntryCard
          entry={makeEntry({ id: 'a' })}
          author={makeMember()}
          nameCollision
          canEdit={false}
        />
        <EntryCard
          entry={makeEntry({ id: 'b', authorName: 'Sam' })}
          author={undefined}
          canEdit={false}
        />
      </>,
    );
    expect(screen.getByText('(joined 26 Nov)')).toBeInTheDocument();
    expect(screen.getByText('Sam')).toBeInTheDocument();
    expect(screen.getByText(e.formerMember)).toBeInTheDocument();
  });

  it('red flag, edited and pending markers are icon + text', () => {
    const { container } = render(
      <EntryCard
        entry={makeEntry({ redFlag: true, edited: true, pending: true, source: 'cloud' })}
        author={makeMember()}
        canEdit={false}
      />,
    );
    expect(screen.getByText(e.redFlag).querySelector('svg')).not.toBeNull();
    expect(screen.getByText(e.edited).querySelector('svg')).not.toBeNull();
    expect(screen.getByTestId('entry-pending')).toHaveTextContent(e.pending);
    expect(screen.getByText('Google Cloud · names hidden')).toBeInTheDocument();
    expect(container.querySelector('[data-source="cloud"] svg')).not.toBeNull();
  });

  it('source chip and edit button call back with the entry', async () => {
    const user = userEvent.setup();
    const entry = makeEntry();
    const onSourceClick = vi.fn();
    const onEdit = vi.fn();
    render(
      <EntryCard
        entry={entry}
        author={makeMember()}
        canEdit
        onSourceClick={onSourceClick}
        onEdit={onEdit}
      />,
    );
    await user.click(
      screen.getByRole('button', { name: /^On this device\. Where was this made\?/ }),
    );
    expect(onSourceClick).toHaveBeenCalledWith(entry);
    await user.click(screen.getByRole('button', { name: 'Edit note from 09:10' }));
    expect(onEdit).toHaveBeenCalledWith(entry);
  });

  it('no edit button when canEdit is false', () => {
    render(
      <EntryCard entry={makeEntry()} author={makeMember()} canEdit={false} onEdit={vi.fn()} />,
    );
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull();
  });

  it('XSS: model and user text render as literal text only', () => {
    const { container } = render(
      <EntryCard
        entry={makeEntry({
          items: [{ kind: 'note', text: XSS, value: '<b>2</b>' }],
          followUps: ['<script>alert(1)</script>'],
        })}
        author={makeMember({ displayName: '<i>Leo</i>' })}
        canEdit={false}
      />,
    );
    expect(container.querySelector('img, script, b, i')).toBeNull();
    expect(screen.getByText(XSS)).toBeInTheDocument();
    expect(screen.getByText('<b>2</b>')).toBeInTheDocument();
    expect(screen.getByText('<i>Leo</i>')).toBeInTheDocument();
    expect(container.textContent).toContain('<script>alert(1)</script>');
  });

  it('skeleton reserves height and announces progress', () => {
    render(<EntrySkeleton />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(e.organizing);
    expect(status).toHaveClass('min-h-24');
  });

  it('axe: card variants have no violations', async () => {
    const { container } = render(
      <main>
        <h1>Timeline</h1>
        <h2>Today</h2>
        <EntryCard
          entry={makeEntry({ redFlag: true, edited: true, pending: true })}
          author={makeMember({ role: 'owner' })}
          canEdit
          onEdit={vi.fn()}
          onSourceClick={vi.fn()}
        />
        <EntryCard
          entry={makeEntry({ id: 'x', source: 'seed', followUps: [] })}
          author={undefined}
          canEdit={false}
        />
        <EntrySkeleton />
      </main>,
    );
    await expectNoAxeViolations(container);
  });

  it('demo seed entries show the fictional persona name, without the Owner badge (F5)', () => {
    render(
      <EntryCard
        entry={makeEntry({ source: 'seed', authorName: 'Aunt Rosa' })}
        author={makeMember({ role: 'owner', displayName: 'Guest' })}
        canEdit
      />,
    );
    expect(screen.getByText('Aunt Rosa')).toBeInTheDocument();
    expect(screen.queryByText('Guest')).not.toBeInTheDocument();
    expect(screen.queryByText(strings.components.entry.owner)).not.toBeInTheDocument();
  });
});
