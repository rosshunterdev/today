// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminView } from './AdminView';
import { BinProvider } from './useBin';
import { db } from '../store/db';
import { addTask, listField, listDay } from '../store/tasks';
import { makeTask } from '../test/factories';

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
  it('crosses off a detail in place, and files the whole group when its main line is crossed off', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: null, fieldId: 'admin', position: 'a0', text: 'Reply to Y' }),
      makeTask({ id: 'a1', day: null, fieldId: 'admin', position: 'a1', indent: 1, text: 'say travel' }),
    ]);
    await renderAdmin();
    fireEvent.click(await screen.findByRole('button', { name: 'Cross off say travel' }));
    await waitFor(async () => expect((await db.tasks.get('a1'))!.done).toBe(true));
    expect((await db.tasks.get('a1'))!.day).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cross off Reply to Y' }));
    await waitFor(async () => expect(await listField('admin')).toEqual([]));
    // dnd-kit keeps a status region of its own, so read the slip by its words.
    expect(screen.getByText('done “Reply to Y” + 1')).toBeInTheDocument();
  });

  it('sends a job to the end of today with >, focusing the heading', async () => {
    await addTask(TODAY, { text: 'already today' });
    await addTask({ field: 'admin' }, { text: 'renew rego' });
    await renderAdmin();
    fireEvent.click(await screen.findByRole('button', { name: 'Move renew rego to today' }));
    await waitFor(async () => expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['already today', 'renew rego']));
    expect(await listField('admin')).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Admin', level: 1 })).toHaveFocus();
  });

  it('files a crossed-off job under today, and the undo brings it back', async () => {
    await addTask({ field: 'admin' }, { text: 'email IRD' });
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
