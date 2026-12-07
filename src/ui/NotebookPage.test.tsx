// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotebookPage } from './NotebookPage';
import { db } from '../store/db';
import { addTask, listField, listDay } from '../store/tasks';
import { mockPointerCoarse } from '../test/media';

const DAY = '2026-10-02';
const lines = () => screen.queryAllByRole('textbox', { name: 'Task' });
const ghost = () => screen.getByRole('textbox', { name: 'New task' });
const li = (i: number) => lines()[i].closest('li')!;

beforeEach(async () => {
  await db.tasks.clear();
  await db.days.clear();
});

async function renderPage() {
  render(<NotebookPage page={DAY} />);
  await screen.findByRole('textbox', { name: 'New task' });
}

describe('NotebookPage writing', () => {
  it('shows a prompt on an empty page', async () => {
    await renderPage();
    expect(ghost()).toHaveAttribute('placeholder', "what's on today?");
  });

  it('puts the cursor in the writing line on open (mouse/trackpad devices)', async () => {
    await renderPage();
    await waitFor(() => expect(ghost()).toHaveFocus());
  });

  it('commits the writing line on Enter and stays there', async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(ghost());
    await user.keyboard('reply to Sam{Enter}groceries{Enter}');
    await waitFor(() => expect(lines()).toHaveLength(2));
    expect(lines().map((l) => (l as HTMLInputElement).value)).toEqual(['reply to Sam', 'groceries']);
    expect(ghost()).toHaveValue('');
    expect(ghost()).toHaveFocus();
  });

  it('does not commit a blank writing line', async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(ghost());
    await user.keyboard('   {Enter}');
    expect(await listDay(DAY)).toHaveLength(0);
  });

  it('saves typed edits', async () => {
    const user = userEvent.setup();
    await addTask(DAY, { text: 'a' });
    await renderPage();
    await user.type(lines()[0], 'bc');
    await waitFor(async () => expect((await listDay(DAY))[0].text).toBe('abc'));
  });

  it('Enter in a middle line inserts an empty line after it and focuses it', async () => {
    const user = userEvent.setup();
    await addTask(DAY, { text: 'a' });
    await addTask(DAY, { text: 'c' });
    await renderPage();
    await user.click(lines()[0]);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(lines()).toHaveLength(3));
    expect(lines()[1]).toHaveValue('');
    await waitFor(() => expect(lines()[1]).toHaveFocus());
  });

  it('Enter on the last line moves to the writing line', async () => {
    const user = userEvent.setup();
    await addTask(DAY, { text: 'a' });
    await renderPage();
    await user.click(lines()[0]);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(ghost()).toHaveFocus());
    expect(lines()).toHaveLength(1);
  });

  it('Backspace on an empty line deletes it and focuses the previous line', async () => {
    const user = userEvent.setup();
    await addTask(DAY, { text: 'a' });
    await addTask(DAY, { text: '' });
    await renderPage();
    await user.click(lines()[1]);
    await user.keyboard('{Backspace}');
    await waitFor(() => expect(lines()).toHaveLength(1));
    await waitFor(() => expect(lines()[0]).toHaveFocus());
  });

  it('Backspace on the only line deletes it and focuses the writing line', async () => {
    const user = userEvent.setup();
    await addTask(DAY, { text: '' });
    await renderPage();
    await user.click(lines()[0]);
    await user.keyboard('{Backspace}');
    await waitFor(() => expect(lines()).toHaveLength(0));
    await waitFor(() => expect(ghost()).toHaveFocus());
  });

  it('Tab makes a sub-step and Shift+Tab undoes it', async () => {
    const user = userEvent.setup();
    await addTask(DAY, { text: 'a' });
    await renderPage();
    await user.click(lines()[0]);
    await user.keyboard('{Tab}');
    await waitFor(() => expect(li(0)).toHaveAttribute('data-indent', '1'));
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    await waitFor(() => expect(li(0)).toHaveAttribute('data-indent', '0'));
  });
});

describe('NotebookPage for tomorrow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('names its lines apart from today’s and uses its own prompt', async () => {
    render(<NotebookPage page={DAY} list="tomorrow" placeholder="what's on tomorrow?" startFocus={false} />);
    const writing = await screen.findByRole('textbox', { name: 'New tomorrow task' });
    expect(writing).toHaveAttribute('placeholder', "what's on tomorrow?");
    await addTask(DAY, { text: 'reply to Sam' });
    expect(await screen.findByRole('textbox', { name: 'Tomorrow task' })).toHaveValue('reply to Sam');
    expect(screen.queryAllByRole('textbox', { name: 'Task' })).toHaveLength(0);
    expect(screen.queryByRole('textbox', { name: 'New task' })).toBeNull();
  });

  it('leaves the cursor alone when startFocus is false, even with a mouse', async () => {
    render(<NotebookPage page={DAY} list="tomorrow" startFocus={false} />);
    const writing = await screen.findByRole('textbox', { name: 'New tomorrow task' });
    await new Promise((r) => setTimeout(r, 20)); // let any focus effect run
    expect(writing).not.toHaveFocus();
  });

  it('takes the cursor when startFocus is true, even on a phone', async () => {
    mockPointerCoarse(true);
    render(<NotebookPage page={DAY} list="tomorrow" startFocus />);
    const writing = await screen.findByRole('textbox', { name: 'New tomorrow task' });
    await waitFor(() => expect(writing).toHaveFocus());
  });
});

describe('NotebookPage as Admin', () => {
  const jobs = () => screen.queryAllByRole('textbox', { name: 'Job' });

  it('writes jobs with no day, under its own labels and prompt', async () => {
    const user = userEvent.setup();
    render(<NotebookPage page={{ field: 'admin' }} list="field:admin" names={{ line: 'Job', ghost: 'New job' }} placeholder="anything to sort out?" />);
    const writing = await screen.findByRole('textbox', { name: 'New job' });
    expect(writing).toHaveAttribute('placeholder', 'anything to sort out?');
    await user.click(writing);
    await user.keyboard('renew rego{Enter}');
    await waitFor(() => expect(jobs()).toHaveLength(1));
    expect((await listField('admin')).map((t) => t.text)).toEqual(['renew rego']);
    expect(await listDay(DAY)).toEqual([]);
  });

  it('hands crossing off and > to the caller, with no > on a heading', async () => {
    await addTask({ field: 'admin' }, { text: 'renew rego' });
    await addTask({ field: 'admin' }, { text: '# car' });
    const onDone = vi.fn();
    const onMoveToday = vi.fn();
    render(<NotebookPage page={{ field: 'admin' }} list="field:admin" names={{ line: 'Job', ghost: 'New job' }} onDone={onDone} onMoveToday={onMoveToday} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cross off renew rego' }));
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ text: 'renew rego' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move renew rego to today' }));
    expect(onMoveToday).toHaveBeenCalledWith(expect.objectContaining({ text: 'renew rego' }), expect.any(HTMLButtonElement));
    expect(screen.queryByRole('button', { name: 'Move car to today' })).not.toBeInTheDocument();
  });
});

describe('writing a group', () => {
  it('Return on an empty indented writing line takes it back out, so a group is written without ⇤', async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(ghost());
    await user.keyboard('Reply to Y{Enter}{Tab}say travel{Enter}say remote{Enter}{Enter}next thing{Enter}');
    await waitFor(() => expect(lines()).toHaveLength(4));
    expect(lines().map((l) => (l as HTMLInputElement).value)).toEqual(['Reply to Y', 'say travel', 'say remote', 'next thing']);
    expect([0, 1, 2, 3].map((i) => li(i).getAttribute('data-indent'))).toEqual(['0', '1', '1', '0']);
  });

  it('Return on an empty detail line un-indents it instead of adding another', async () => {
    const user = userEvent.setup();
    await addTask(DAY, { text: 'Reply to Y' });
    await addTask(DAY, { text: '', indent: 1 });
    await addTask(DAY, { text: 'after' });
    await renderPage();
    await waitFor(() => expect(lines()).toHaveLength(3));
    await user.click(lines()[1]);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(li(1)).toHaveAttribute('data-indent', '0'));
    expect(lines()).toHaveLength(3);
  });
});
