// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectBoard } from './ProjectBoard';
import { db } from '../store/db';
import { addProject } from '../store/projects';
import { addStep, moveStep } from '../store/steps';
import { listDay, updateText } from '../store/tasks';
import { mockPointerCoarse } from '../test/media';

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

  it('shows reorder handles and no Move menu on mouse devices', async () => {
    mockPointerCoarse(false);
    await addStep(id, 'a');
    render(<ProjectBoard id={id} today={TODAY} />);
    expect(await screen.findByRole('button', { name: 'Reorder a' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Move a' })).toBeNull();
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
    render(<ProjectBoard id={id} today={TODAY} />);
    const input = await screen.findByDisplayValue('one');
    await updateText(a.id, 'two');
    expect(await screen.findByDisplayValue('two')).toBeInTheDocument();
    await user.click(input);
    await user.type(input, ' more');
    await updateText(a.id, 'three');
    await vi.waitFor(async () => expect((await db.tasks.get(a.id))!.text).toBe('three'));
    expect(input).toHaveValue('two more');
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

