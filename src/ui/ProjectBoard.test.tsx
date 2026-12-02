// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectBoard } from './ProjectBoard';
import { db } from '../store/db';
import { addProject } from '../store/projects';
import { addStep, moveStep } from '../store/steps';
import { listDay, updateText } from '../store/tasks';
import { mockPointerCoarse } from '../test/media';

// Read from disk: Vitest hands CSS imports to tests empty, ?raw included. The module name is a variable
// because the app's tsconfig has no Node types.
const fsModule = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as { readFileSync: (path: string, encoding: 'utf8') => string };
const styles = readFileSync('src/styles.css', 'utf8');

const TODAY = '2026-11-30';
let id: string;

beforeEach(async () => {
  await Promise.all([db.projects.clear(), db.tasks.clear()]);
  mockPointerCoarse(true);
  id = (await addProject('Vonuts')).id;
});
afterEach(() => {
  vi.restoreAllMocks();
  window.location.hash = '';
});

const column = (name: string) => screen.getByRole('region', { name });

describe('ProjectBoard', () => {
  it('shows To Do, Doing and Done with their cards', async () => {
    const a = await addStep(id, 'design the logo');
    await addStep(id, 'pick a font');
    await moveStep(a.id, 'doing', null, null);
    render(<ProjectBoard id={id} today={TODAY} />);
    await screen.findByRole('region', { name: 'Doing' }); // the board renders once the project has loaded
    expect(await within(column('Doing')).findByDisplayValue('design the logo')).toBeInTheDocument();
    expect(within(column('To Do')).getByDisplayValue('pick a font')).toBeInTheDocument();
  });

  it('adds a step to To Do from its writing line', async () => {
    const user = userEvent.setup();
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.type(await screen.findByRole('textbox', { name: 'New step' }), 'pick a font{Enter}');
    expect(await within(column('To Do')).findByDisplayValue('pick a font')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'New step' })).toHaveValue('');
  });

  it('moves a card with its Move menu, keeping one Doing card', async () => {
    const user = userEvent.setup();
    await addStep(id, 'a');
    await addStep(id, 'b');
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Move a' }), 'doing');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Move b' }), 'doing');
    expect(await within(column('Doing')).findByDisplayValue('b')).toBeInTheDocument();
    expect(within(column('To Do')).getByDisplayValue('a')).toBeInTheDocument();
  });

  // A mouse in a narrow window sees one column at a time, so it still needs the Move menu to change column.
  // The stylesheet hides that menu on wide screens with a mouse (jsdom applies no CSS: see the test below).
  it('shows reorder handles on mouse devices and keeps the Move menu', async () => {
    mockPointerCoarse(false);
    await addStep(id, 'a');
    render(<ProjectBoard id={id} today={TODAY} />);
    expect(await screen.findByRole('button', { name: 'Reorder a' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Move a' })).toBeInTheDocument();
  });

  // The panel scrolls, so the card itself would be clipped at its edge. A copy follows the pointer instead.
  it('lifts a copy of the card above the board while it is dragged', async () => {
    mockPointerCoarse(false);
    await addStep(id, 'pick a font');
    const { container } = render(<ProjectBoard id={id} today={TODAY} />);
    const handle = await screen.findByRole('button', { name: 'Reorder pick a font' });
    expect(document.querySelector('.step-overlay')).toBeNull();
    await act(async () => {
      fireEvent.keyDown(handle, { code: 'Space' });
    });
    const overlay = document.querySelector('.step-overlay');
    expect(overlay).toHaveTextContent('pick a font');
    expect(container.querySelector('.step-card[data-dragging="true"]')).not.toBeNull(); // the card stays as a placeholder
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0)); // the keyboard sensor starts listening for keys on the next tick
      fireEvent.keyDown(handle, { code: 'Escape' });
    });
    await waitFor(() => expect(document.querySelector('.step-overlay')).toBeNull());
    await waitFor(() => expect(handle).toHaveFocus()); // dnd-kit hands focus back a frame later; let it land before the next test
  });

  it('hides the Move menu only on wide screens with a mouse', () => {
    expect(styles).toMatch(/@media \(min-width: 64rem\) and \(pointer: fine\) \{\s*\.step-move \{\s*display: none;\s*\}\s*\}/);
  });

  it('shows no reorder handle on touch devices', async () => {
    await addStep(id, 'a');
    render(<ProjectBoard id={id} today={TODAY} />);
    await screen.findByRole('combobox', { name: 'Move a' });
    expect(screen.queryByRole('button', { name: 'Reorder a' })).toBeNull();
  });

  it('sends the Doing card to today', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'design the logo');
    await moveStep(a.id, 'doing', null, null);
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.click(await screen.findByRole('button', { name: '→ Today' }));
    expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['design the logo']);
    expect(await screen.findByText('On today')).toBeInTheDocument();
  });

  it('only the Doing card has → Today and Focus', async () => {
    await addStep(id, 'waiting');
    render(<ProjectBoard id={id} today={TODAY} />);
    await screen.findByDisplayValue('waiting');
    expect(screen.queryByRole('button', { name: '→ Today' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Focus' })).toBeNull();
  });

  it('edits and deletes a card', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'typo');
    render(<ProjectBoard id={id} today={TODAY} />);
    const input = await screen.findByDisplayValue('typo');
    await user.clear(input);
    await user.type(input, 'fixed');
    await user.tab();
    expect((await db.tasks.get(a.id))!.text).toBe('fixed');
    await user.click(await screen.findByRole('button', { name: 'Delete fixed' }));
    expect((await db.tasks.get(a.id))!.deleted).toBe(true);
  });

  it('keeps focus on the next control after a card saves', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'typo');
    render(<ProjectBoard id={id} today={TODAY} />);
    const input = await screen.findByDisplayValue('typo');
    await user.clear(input);
    await user.type(input, 'fixed');
    await user.tab();
    await vi.waitFor(async () => expect((await db.tasks.get(a.id))!.text).toBe('fixed'));
    // The card must not remount on save: the Delete button keeps the focus the tab gave it.
    expect(await screen.findByRole('button', { name: 'Delete fixed' })).toHaveFocus();
  });

  it('shows words changed elsewhere, unless the card is being typed in', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'one');
    const b = await addStep(id, 'other');
    render(<ProjectBoard id={id} today={TODAY} />);
    const input = await screen.findByDisplayValue('one');
    await updateText(a.id, 'two');
    expect(await screen.findByDisplayValue('two')).toBeInTheDocument();
    await user.click(input);
    await user.type(input, ' more');
    await updateText(a.id, 'three');
    // The other card changes after this one: once it shows, the board has rendered with 'three' too.
    await updateText(b.id, 'other, later');
    expect(await screen.findByDisplayValue('other, later')).toBeInTheDocument();
    expect(input).toHaveValue('two more');
  });

  it('follows words changed elsewhere while a card has focus but no typing, and does not save old words over them', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'one');
    const b = await addStep(id, 'other');
    render(<ProjectBoard id={id} today={TODAY} />);
    const input = await screen.findByDisplayValue('one');
    await user.click(input); // e.g. the window regains focus before the sync lands
    await updateText(a.id, 'synced');
    await updateText(b.id, 'other, later');
    await screen.findByDisplayValue('other, later');
    await user.tab();
    await updateText(b.id, 'other, last');
    await screen.findByDisplayValue('other, last');
    expect((await db.tasks.get(a.id))!.text).toBe('synced');
    expect(input).toHaveValue('synced');
  });

  it('does not save a card with its words cleared', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'typo');
    render(<ProjectBoard id={id} today={TODAY} />);
    const input = await screen.findByDisplayValue('typo');
    await user.clear(input);
    await user.tab();
    expect((await db.tasks.get(a.id))!.text).toBe('typo');
    expect(input).toHaveValue('typo');
  });

  it('does not save an empty project name', async () => {
    const user = userEvent.setup();
    render(<ProjectBoard id={id} today={TODAY} />);
    const name = await screen.findByRole('textbox', { name: 'Project name' });
    await user.clear(name);
    await user.tab();
    expect((await db.projects.get(id))!.name).toBe('Vonuts');
    expect(name).toHaveValue('Vonuts');
  });

  it('keeps notes and renames the project', async () => {
    const user = userEvent.setup();
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.type(await screen.findByRole('textbox', { name: 'Notes' }), 'logo first');
    await user.tab();
    expect((await db.projects.get(id))!.notes).toBe('logo first');
    const name = screen.getByRole('textbox', { name: 'Project name' });
    await user.clear(name);
    await user.type(name, 'Vonuts NZ');
    await user.tab();
    expect((await db.projects.get(id))!.name).toBe('Vonuts NZ');
  });

  describe('notes save as you type', () => {
    // Only the timers are faked, once the board has loaded: Dexie and fake-indexeddb keep running for real.
    const later = (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('saves notes half a second after the last keystroke, while the name waits for blur', async () => {
      render(<ProjectBoard id={id} today={TODAY} />);
      const notes = await screen.findByRole('textbox', { name: 'Notes' });
      const name = screen.getByRole('textbox', { name: 'Project name' });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      fireEvent.focus(notes);
      fireEvent.change(notes, { target: { value: 'logo' } });
      later(300);
      fireEvent.change(notes, { target: { value: 'logo first' } });
      later(499);
      expect((await db.projects.get(id))!.notes).toBe('');
      later(1);
      await vi.waitFor(async () => expect((await db.projects.get(id))!.notes).toBe('logo first'));
      expect(notes).toHaveValue('logo first');

      fireEvent.focus(name);
      fireEvent.change(name, { target: { value: 'Vonuts NZ' } });
      later(2000);
      expect((await db.projects.get(id))!.name).toBe('Vonuts');
    });

    it('saves typed notes when the board closes before the half second is up', async () => {
      const { unmount } = render(<ProjectBoard id={id} today={TODAY} />);
      const notes = await screen.findByRole('textbox', { name: 'Notes' });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      fireEvent.focus(notes);
      fireEvent.change(notes, { target: { value: 'logo first' } });
      later(200);
      unmount();
      await vi.waitFor(async () => expect((await db.projects.get(id))!.notes).toBe('logo first'));
    });
  });

  it('archives and returns to Projects', async () => {
    const user = userEvent.setup();
    window.location.hash = `#project/${id}`;
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.click(await screen.findByRole('button', { name: 'Archive' }));
    expect((await db.projects.get(id))!.archived).toBe(true);
    expect(window.location.hash).toBe('#projects');
  });

  it('deletes only on the second tap', async () => {
    const user = userEvent.setup();
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.click(await screen.findByRole('button', { name: 'Delete project' }));
    expect((await db.projects.get(id))!.deleted).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Confirm delete project' }));
    expect((await db.projects.get(id))!.deleted).toBe(true);
    expect(window.location.hash).toBe('#projects');
  });

  it('on phones shows one column at a time with tabs', async () => {
    const user = userEvent.setup();
    render(<ProjectBoard id={id} today={TODAY} />);
    const tabs = await screen.findByRole('tablist', { name: 'Columns' });
    await user.click(within(tabs).getByRole('tab', { name: 'Done' }));
    expect(screen.getByRole('tab', { name: 'Done' })).toHaveAttribute('aria-selected', 'true');
    expect(document.querySelector('.board-columns')).toHaveAttribute('data-show', 'done');
  });

  it('shows nothing broken for a project that does not exist', async () => {
    render(<ProjectBoard id="missing" today={TODAY} />);
    expect(await screen.findByText('This project isn’t here.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Projects' })).toHaveAttribute('href', '#projects');
  });

  it('opens Focus from the Doing card and closes it again', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'design the logo');
    await moveStep(a.id, 'doing', null, null);
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.click(await screen.findByRole('button', { name: 'Focus' }));
    expect(await screen.findByRole('dialog', { name: 'Focus' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Exit' }));
    expect(screen.queryByRole('dialog', { name: 'Focus' })).toBeNull();
  });

  it('makes the board inert while Focus is open', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'design the logo');
    await moveStep(a.id, 'doing', null, null);
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.click(await screen.findByRole('button', { name: 'Focus' }));
    await screen.findByRole('dialog', { name: 'Focus' });
    expect(screen.getByLabelText('New step').closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('dialog', { name: 'Focus' }).closest('[inert]')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Exit' }));
    expect(screen.getByLabelText('New step').closest('[inert]')).toBeNull();
  });

  it('returns focus to the Focus button when Focus closes', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'design the logo');
    await moveStep(a.id, 'doing', null, null);
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.click(await screen.findByRole('button', { name: 'Focus' }));
    await screen.findByRole('dialog', { name: 'Focus' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Focus' })).toHaveFocus());
  });

  it('returns focus to the Projects link when the Doing card is gone after Focus', async () => {
    const user = userEvent.setup();
    const a = await addStep(id, 'design the logo');
    await moveStep(a.id, 'doing', null, null);
    render(<ProjectBoard id={id} today={TODAY} />);
    await user.click(await screen.findByRole('button', { name: 'Focus' }));
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    await user.click(await screen.findByRole('button', { name: 'Exit' }));
    await waitFor(() => expect(screen.getByRole('link', { name: '← Projects' })).toHaveFocus());
  });
});

