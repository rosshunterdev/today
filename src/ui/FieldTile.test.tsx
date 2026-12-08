// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DndContext } from '@dnd-kit/core';
import { FieldTiles } from './FieldTile';
import { BinProvider } from './useBin';
import { db } from '../store/db';
import { getField } from '../store/fields';
import { addTask, listDay, listField } from '../store/tasks';

const TODAY = '2026-12-07';
const T = '2026-12-07T00:00:00.000Z';

beforeEach(async () => {
  await Promise.all([db.fields.clear(), db.tasks.clear()]);
  await db.fields.add({ id: 'support', title: 'Support work', kind: 'lines', layout: { x: 7, y: 8, w: 5, h: 8 }, createdAt: T, updatedAt: T, deleted: false });
});

function renderTiles() {
  render(
    <BinProvider>
      <DndContext>
        <FieldTiles today={TODAY} />
      </DndContext>
    </BinProvider>,
  );
}

describe('FieldTiles', () => {
  it('shows each field with its title, and writes lines named after it', async () => {
    const user = userEvent.setup();
    renderTiles();
    expect(await screen.findByRole('textbox', { name: 'Field title' })).toHaveValue('Support work');
    await user.click(await screen.findByRole('textbox', { name: 'New task in Support work' }));
    await user.keyboard('roster for Sat{Enter}');
    await waitFor(async () => expect((await listField('support')).map((t) => t.text)).toEqual(['roster for Sat']));
    expect(await screen.findByRole('textbox', { name: 'Task in Support work' })).toHaveValue('roster for Sat');
  });

  it('renames a field, and calls an emptied one Untitled', async () => {
    const user = userEvent.setup();
    renderTiles();
    const title = await screen.findByRole('textbox', { name: 'Field title' });
    await user.clear(title);
    await user.type(title, 'Work{Enter}');
    await waitFor(async () => expect((await getField('support'))!.title).toBe('Work'));
    await user.clear(title);
    await user.tab();
    await waitFor(async () => expect((await getField('support'))!.title).toBe(''));
    expect(await screen.findByRole('region', { name: 'Untitled' })).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'New task in Untitled' })).toBeInTheDocument();
  });

  it('files a crossed-off line under today, with an undo slip', async () => {
    await addTask({ field: 'support' }, { text: 'timesheet' });
    renderTiles();
    fireEvent.click(await screen.findByRole('button', { name: 'Cross off timesheet' }));
    await waitFor(async () => expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['timesheet']));
    expect(await listField('support')).toEqual([]);
    expect(screen.getByText('done “timesheet”')).toBeInTheDocument();
  });

  it('deletes a field and its lines from its menu, and undo brings them back', async () => {
    const user = userEvent.setup();
    await addTask({ field: 'support' }, { text: 'roster' });
    renderTiles();
    await user.click(await screen.findByRole('button', { name: 'Support work options' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete field' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Support work' })).not.toBeInTheDocument());
    expect(screen.getByText('binned “Support work” + 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'undo' }));
    expect(await screen.findByRole('region', { name: 'Support work' })).toBeInTheDocument();
    expect((await listField('support')).map((t) => t.text)).toEqual(['roster']);
  });

  it('moves focus into the menu when it opens, and Escape closes it and returns focus to the button', async () => {
    const user = userEvent.setup();
    renderTiles();
    const button = await screen.findByRole('button', { name: 'Support work options' });
    await user.click(button);
    expect(screen.getByRole('menuitem', { name: 'Delete field' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    // Escape also works while focus is still on the button, for a menu opened and left there.
    await user.click(button);
    button.focus();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('adds an untitled field with its title ready to type', async () => {
    const user = userEvent.setup();
    renderTiles();
    await user.click(await screen.findByRole('button', { name: '+ field' }));
    await waitFor(() => expect(screen.getAllByRole('textbox', { name: 'Field title' })).toHaveLength(2));
    expect(screen.getAllByRole('textbox', { name: 'Field title' })[1]).toHaveFocus();
  });
});
