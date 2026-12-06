// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminView } from './AdminView';
import { BinProvider } from './useBin';
import { db } from '../store/db';
import { addTask, listAdmin, listDay } from '../store/tasks';

const TODAY = '2026-12-03';

beforeEach(async () => {
  await db.tasks.clear();
});

async function renderAdmin() {
  render(
    <BinProvider>
      <AdminView today={TODAY} />
    </BinProvider>,
  );
  await screen.findByRole('textbox', { name: 'New job' });
}

describe('AdminView', () => {
  it('sends a job to the end of today with >, focusing the heading', async () => {
    await addTask(TODAY, { text: 'already today' });
    await addTask(null, { text: 'renew rego' });
    await renderAdmin();
    fireEvent.click(await screen.findByRole('button', { name: 'Move renew rego to today' }));
    await waitFor(async () => expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['already today', 'renew rego']));
    expect(await listAdmin()).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Admin', level: 1 })).toHaveFocus();
  });

  it('files a crossed-off job under today, and the undo brings it back', async () => {
    await addTask(null, { text: 'email IRD' });
    await renderAdmin();
    fireEvent.click(await screen.findByRole('button', { name: 'Cross off email IRD' }));
    await waitFor(() => expect(screen.queryAllByRole('textbox', { name: 'Job' })).toHaveLength(0));
    expect((await listDay(TODAY))[0]).toMatchObject({ text: 'email IRD', done: true });
    // The crossed-off line left the list, so focus lands on the heading instead of falling to the page.
    expect(screen.getByRole('heading', { name: 'Admin', level: 1 })).toHaveFocus();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'undo' }));
    });
    await waitFor(() => expect(screen.getAllByRole('textbox', { name: 'Job' })).toHaveLength(1));
    expect(await listDay(TODAY)).toEqual([]);
  });
});
