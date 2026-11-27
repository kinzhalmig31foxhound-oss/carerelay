import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { strings } from '../../strings';
import { Composer, COMPOSER_MAX } from './Composer';
import { expectNoAxeViolations } from './test/axe';

const s = strings.components.composer;
const NOW = new Date(2026, 10, 28, 12, 0);
const now = () => new Date(NOW);

function note() {
  return screen.getByRole('textbox', { name: s.label });
}

describe('Composer (F1, 10.2)', () => {
  it('saves the trimmed note with "now" by default and then clears', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Composer onSave={onSave} busy={false} now={now} />);
    const save = screen.getByRole('button', { name: s.save });
    expect(save).toBeDisabled();
    expect(note()).toHaveAttribute('placeholder', s.placeholder);
    expect(note()).toHaveAttribute('maxLength', String(COMPOSER_MAX));

    await user.type(note(), '  Gave 2 BP tablets at 9  ');
    expect(save).toBeEnabled();
    await user.click(save);
    expect(onSave).toHaveBeenCalledWith('Gave 2 BP tablets at 9', NOW);
    expect(note()).toHaveValue('');
  });

  it('keeps the text when an async save fails, clears when it resolves', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(undefined);
    render(<Composer onSave={onSave} busy={false} now={now} />);
    await user.type(note(), 'Lunch half');
    await user.click(screen.getByRole('button', { name: s.save }));
    await act(() => Promise.resolve());
    expect(note()).toHaveValue('Lunch half');
    await user.click(screen.getByRole('button', { name: s.save }));
    await waitFor(() => {
      expect(note()).toHaveValue('');
    });
  });

  it('counter appears at 1,000 characters, announces, and the note is capped at 1,200', () => {
    render(<Composer onSave={vi.fn()} busy={false} now={now} />);
    fireEvent.change(note(), { target: { value: 'a'.repeat(999) } });
    expect(screen.queryByTestId('composer-counter')).toBeNull();

    fireEvent.change(note(), { target: { value: 'a'.repeat(1000) } });
    expect(screen.getByTestId('composer-counter')).toHaveTextContent('1,000 / 1,200');
    expect(note()).toHaveAccessibleDescription('1,000 / 1,200');
    expect(screen.getByTestId('composer-announcement')).toHaveTextContent('200 characters left.');

    fireEvent.change(note(), { target: { value: 'b'.repeat(1500) } });
    expect(note()).toHaveValue('b'.repeat(1200));
    expect(screen.getByTestId('composer-counter')).toHaveTextContent('1,200 / 1,200');
    expect(screen.getByTestId('composer-announcement')).toHaveTextContent(s.limitReached);
  });

  it('"When?" picker: bounded to 7 days back and now; saves the chosen time', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Composer onSave={onSave} busy={false} now={now} />);
    const pill = screen.getByRole('button', { name: /When\?\s*Now/ });
    expect(pill).toHaveAttribute('aria-expanded', 'false');
    await user.click(pill);
    expect(pill).toHaveAttribute('aria-expanded', 'true');
    const when = screen.getByLabelText(s.whenLabel);
    expect(when).toHaveAttribute('type', 'datetime-local');
    expect(when).toHaveAttribute('min', '2026-11-21T12:00');
    expect(when).toHaveAttribute('max', '2026-11-28T12:00');

    fireEvent.change(when, { target: { value: '2026-11-27T08:30' } });
    expect(pill).toHaveTextContent('Yesterday 08:30');
    await user.type(note(), 'Nap 2-3pm');
    await user.click(screen.getByRole('button', { name: s.save }));
    expect(onSave).toHaveBeenCalledWith('Nap 2-3pm', new Date(2026, 10, 27, 8, 30));
  });

  it.each([
    ['older than 7 days', '2026-11-20T11:59'],
    ['in the future', '2026-11-28T12:01'],
  ])('blocks a time %s with a clear error', async (_label, value) => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Composer onSave={onSave} busy={false} now={now} />);
    await user.click(screen.getByRole('button', { name: /When\?/ }));
    const when = screen.getByLabelText(s.whenLabel);
    fireEvent.change(when, { target: { value } });
    expect(when).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(s.whenError)).toBeInTheDocument();
    await user.type(note(), 'Walk');
    await user.click(screen.getByRole('button', { name: s.save }));
    expect(onSave).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(when).toHaveFocus();
    });

    await user.click(screen.getByRole('button', { name: s.useNow }));
    expect(screen.queryByText(s.whenError)).toBeNull();
    await user.click(screen.getByRole('button', { name: s.save }));
    expect(onSave).toHaveBeenCalledWith('Walk', NOW);
  });

  it('shows stage text while busy and ignores extra submits', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const { rerender } = render(
      <Composer onSave={onSave} busy stage="on_device" now={now} value="Dizzy" />,
    );
    expect(screen.getByTestId('composer-stage')).toHaveTextContent('Organizing on this device…');
    const save = screen.getByRole('button', { name: s.save });
    expect(save).toHaveAttribute('aria-busy', 'true');
    await user.click(save);
    expect(onSave).not.toHaveBeenCalled();

    rerender(<Composer onSave={onSave} busy stage="cloud" now={now} value="Dizzy" />);
    expect(screen.getByTestId('composer-stage')).toHaveTextContent(
      'Organizing with Google Cloud (names hidden)…',
    );
    rerender(<Composer onSave={onSave} busy={false} stage={null} now={now} value="Dizzy" />);
    expect(screen.getByTestId('composer-stage')).toHaveTextContent('');
  });

  it('controlled value (example chips prefill) and Ctrl+Enter submits', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onChange = vi.fn();
    render(
      <Composer
        onSave={onSave}
        busy={false}
        now={now}
        value="Ate half lunch"
        onChange={onChange}
      />,
    );
    expect(note()).toHaveValue('Ate half lunch');
    note().focus();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSave).toHaveBeenCalledWith('Ate half lunch', NOW);
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('disabled composer cannot be used; AI mode chip is shown when given', () => {
    render(<Composer onSave={vi.fn()} busy={false} disabled aiMode="cloud" now={now} />);
    expect(note()).toBeDisabled();
    expect(screen.getByRole('button', { name: s.save })).toBeDisabled();
    expect(screen.getByText(strings.components.aiMode.cloud)).toBeInTheDocument();
  });

  it('axe: no violations (with counter and picker open)', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <main>
        <h1>Log</h1>
        <Composer onSave={vi.fn()} busy={false} aiMode="on_device" now={now} />
      </main>,
    );
    fireEvent.change(note(), { target: { value: 'a'.repeat(1001) } });
    await user.click(screen.getByRole('button', { name: /When\?/ }));
    await expectNoAxeViolations(container);
  });
});
