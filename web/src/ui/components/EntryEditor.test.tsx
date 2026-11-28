import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { strings } from '../../strings';
import { EntryEditor } from './EntryEditor';
import { expectNoAxeViolations } from './test/axe';
import { at, makeEntry, XSS } from './test/fixtures';

const s = strings.components.editor;

function setup(props: Partial<Parameters<typeof EntryEditor>[0]> = {}) {
  const user = userEvent.setup();
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(<EntryEditor open entry={makeEntry()} onSave={onSave} onCancel={onCancel} {...props} />);
  return { user, onSave, onCancel, dialog: screen.getByRole('dialog', { name: s.title }) };
}

describe('EntryEditor (10.3, F1 step 6)', () => {
  it('pre-fills items and to-dos, and saves edits (kind, text, value)', async () => {
    const { user, onSave, dialog } = setup();
    const kinds = within(dialog).getAllByLabelText(s.kind);
    const texts = within(dialog).getAllByLabelText(s.text);
    const values = within(dialog).getAllByLabelText(s.value);
    expect(texts.map((t) => (t as HTMLInputElement).value)).toEqual([
      'Blood-pressure tablets',
      'Lunch',
      'Dizzy after tablets',
    ]);
    expect(within(dialog).getByLabelText(s.followUp(1))).toHaveValue('Refill metformin by Friday');

    await user.selectOptions(at(kinds, 2), 'mood');
    await user.clear(at(texts, 1));
    await user.type(at(texts, 1), '  Soup  ');
    await user.clear(at(values, 0));
    await user.type(at(values, 0), '2 tablets');
    await user.click(within(dialog).getByRole('button', { name: s.save }));

    expect(onSave).toHaveBeenCalledWith(
      [
        { kind: 'med', text: 'Blood-pressure tablets', value: '2 tablets' },
        { kind: 'meal', text: 'Soup', value: 'half' },
        { kind: 'mood', text: 'Dizzy after tablets', value: '' },
      ],
      ['Refill metformin by Friday'],
    );
  });

  it('removes and adds items and to-dos; blank new rows are dropped', async () => {
    const { user, onSave, dialog } = setup();
    await user.click(within(dialog).getByRole('button', { name: s.removeItem(2) }));
    expect(within(dialog).getAllByLabelText(s.text)).toHaveLength(2);

    await user.click(within(dialog).getByRole('button', { name: s.addItem }));
    const texts = within(dialog).getAllByLabelText(s.text);
    expect(texts).toHaveLength(3);
    await waitFor(() => {
      expect(within(dialog).getAllByLabelText(s.kind)[2]).toHaveFocus();
    });
    await user.type(at(texts, 2), 'Short walk');
    await user.selectOptions(at(within(dialog).getAllByLabelText(s.kind), 2), 'activity');

    await user.click(within(dialog).getByRole('button', { name: s.removeFollowUp(1) }));
    await user.click(within(dialog).getByRole('button', { name: s.addFollowUp }));
    await user.click(within(dialog).getByRole('button', { name: s.addFollowUp }));
    await user.type(within(dialog).getByLabelText(s.followUp(1)), 'Call GP');

    await user.click(within(dialog).getByRole('button', { name: s.save }));
    expect(onSave).toHaveBeenCalledWith(
      [
        { kind: 'med', text: 'Blood-pressure tablets', value: '2' },
        { kind: 'symptom', text: 'Dizzy after tablets', value: '' },
        { kind: 'activity', text: 'Short walk', value: '' },
      ],
      ['Call GP'],
    );
  });

  it('validates 120-character limits and required text, focusing the first problem', async () => {
    const { user, onSave, dialog } = setup();
    const texts = within(dialog).getAllByLabelText(s.text);
    await user.clear(at(texts, 0));
    await user.paste('x'.repeat(121));
    expect(within(dialog).getByText('121 / 120')).toBeInTheDocument();
    await user.clear(at(texts, 1));
    await user.click(within(dialog).getByRole('button', { name: s.save }));

    expect(onSave).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('alert')).toHaveTextContent(s.fixErrors);
    expect(texts[0]).toHaveAttribute('aria-invalid', 'true');
    expect(texts[0]).toHaveFocus();
    expect(within(dialog).getByText(s.tooLong(120))).toBeInTheDocument();
    // Item 2 still has a value ("half"), so its text is required.
    expect(texts[1]).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByText(s.required)).toBeInTheDocument();

    await user.clear(at(texts, 0));
    await user.paste('x'.repeat(120));
    await user.type(at(texts, 1), 'Lunch');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: s.save }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('nothing left: says so inside the sheet and does not save', async () => {
    const { user, onSave, dialog } = setup();
    for (let n = 3; n >= 1; n--) {
      await user.click(within(dialog).getByRole('button', { name: s.removeItem(n) }));
    }
    await user.click(within(dialog).getByRole('button', { name: s.removeFollowUp(1) }));
    await user.click(within(dialog).getByRole('button', { name: s.save }));

    expect(onSave).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('alert')).toHaveTextContent(s.empty);
    expect(within(dialog).getByRole('button', { name: s.addItem })).toHaveFocus();

    // Adding one to-do back clears the message and saves.
    await user.click(within(dialog).getByRole('button', { name: s.addFollowUp }));
    await user.type(within(dialog).getByLabelText(s.followUp(1)), 'Call the clinic');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: s.save }));
    expect(onSave).toHaveBeenCalledWith([], ['Call the clinic']);
  });

  it('limits items to 8 and to-dos to 4', async () => {
    const { user, dialog } = setup();
    const addItem = within(dialog).getByRole('button', { name: s.addItem });
    for (let i = 0; i < 5; i++) await user.click(addItem);
    expect(within(dialog).getAllByLabelText(s.text)).toHaveLength(8);
    expect(addItem).toBeDisabled();
    expect(within(dialog).getByText(s.maxItems(8))).toBeInTheDocument();
    const addTodo = within(dialog).getByRole('button', { name: s.addFollowUp });
    for (let i = 0; i < 3; i++) await user.click(addTodo);
    expect(addTodo).toBeDisabled();
  });

  it('cancel and Escape call onCancel; delete asks to confirm', async () => {
    const onDelete = vi.fn();
    const { user, onCancel, dialog } = setup({ onDelete });
    await user.click(within(dialog).getByRole('button', { name: s.cancel }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(2);

    await user.click(within(dialog).getByRole('button', { name: s.delete }));
    expect(within(dialog).getByText(s.deleteConfirm)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: s.deleteNo }));
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: s.delete }));
    await user.click(within(dialog).getByRole('button', { name: s.deleteYes }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('shows where it was made; no delete without onDelete; text stays literal', async () => {
    const onSourceClick = vi.fn();
    const { user, dialog } = setup({
      entry: makeEntry({ source: 'cloud', items: [{ kind: 'note', text: XSS, value: '' }] }),
      onSourceClick,
    });
    expect(within(dialog).getByText(s.whereMade)).toBeInTheDocument();
    expect(within(dialog).getByText('gemini-nano')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: s.delete })).toBeNull();
    expect(within(dialog).getByLabelText(s.text)).toHaveValue(XSS);
    expect(dialog.querySelector('img')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: /Google Cloud, names hidden/ }));
    expect(onSourceClick).toHaveBeenCalledTimes(1);
  });

  it('busy: save shows loading and does not submit twice', async () => {
    const { user, onSave, dialog } = setup({ busy: true });
    const save = within(dialog).getByRole('button', { name: s.save });
    expect(save).toHaveAttribute('aria-busy', 'true');
    await user.click(save);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('axe: no violations (with errors shown)', async () => {
    const { user, dialog } = setup({ onDelete: vi.fn() });
    await user.clear(at(within(dialog).getAllByLabelText(s.text), 1));
    await user.click(within(dialog).getByRole('button', { name: s.save }));
    await expectNoAxeViolations(document.body);
  });
});
