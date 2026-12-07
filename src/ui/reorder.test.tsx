// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DragBoard } from './DragBoard';
import { BinProvider } from './useBin';
import { NotebookPage } from './NotebookPage';
import { db } from '../store/db';
import { addTask } from '../store/tasks';
import { mockPointerCoarse } from '../test/media';

const DAY = '2026-10-02';

beforeEach(async () => {
  await db.tasks.clear();
  await db.days.clear();
  await addTask(DAY, { text: 'a' });
  await addTask(DAY, { text: 'b' });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('reorder affordance', () => {
  it('shows a handle per line on a mouse/trackpad device', async () => {
    mockPointerCoarse(false);
    render(<NotebookPage page={DAY} />);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Reorder' })).toHaveLength(2));
  });

  it('shows no handle on a touch device', async () => {
    mockPointerCoarse(true);
    render(<NotebookPage page={DAY} />);
    await waitFor(() => expect(screen.getAllByRole('textbox', { name: 'Task' })).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Reorder' })).toBeNull();
  });
});

describe('lifting a group', () => {
  it('dims the details in place and shows them in the overlay, with how many more', async () => {
    await db.tasks.clear();
    await addTask(DAY, { text: 'Reply to Y' });
    for (const text of ['say travel', 'say remote', 'ask about dates']) await addTask(DAY, { text, indent: 1 });
    mockPointerCoarse(false);
    render(
      <BinProvider>
        <DragBoard day={DAY} tomorrow="2026-10-03" week="2026-09-28">
          <NotebookPage page={DAY} />
        </DragBoard>
      </BinProvider>,
    );
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Reorder' })).toHaveLength(4));
    const li = (i: number) => screen.getAllByRole('textbox', { name: 'Task' })[i].closest('li')!;
    expect(li(1)).not.toHaveAttribute('data-dimmed');

    const grip = screen.getAllByRole('button', { name: 'Reorder' })[0];
    grip.focus();
    fireEvent.keyDown(grip, { code: 'Space', key: ' ' });

    await waitFor(() => expect(li(1)).toHaveAttribute('data-dimmed', 'true'));
    expect(li(3)).toHaveAttribute('data-dimmed', 'true');
    expect(li(0)).not.toHaveAttribute('data-dimmed');
    const overlay = document.querySelector('.drag-overlay')!;
    expect(overlay).toHaveTextContent('Reply to Y');
    expect(overlay).toHaveTextContent('say travel');
    expect(overlay).toHaveTextContent('say remote');
    expect(overlay).not.toHaveTextContent('ask about dates');
    expect(overlay).toHaveTextContent('+ 1 more');

    fireEvent.keyDown(grip, { code: 'Escape', key: 'Escape' });
    await waitFor(() => expect(li(1)).not.toHaveAttribute('data-dimmed'));
  });
});
