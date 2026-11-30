// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectsView } from './ProjectsView';
import { db } from '../store/db';
import { addProject, archiveProject } from '../store/projects';
import { addStep, moveStep } from '../store/steps';
import { mockPointerCoarse } from '../test/media';

const TODAY = '2026-11-30';

beforeEach(async () => {
  await Promise.all([db.projects.clear(), db.tasks.clear()]);
  mockPointerCoarse(false);
});
afterEach(() => {
  vi.restoreAllMocks();
  window.location.hash = '';
});

describe('ProjectsView', () => {
  it('lists projects in order, each with its next task', async () => {
    const a = await addProject('Vonuts');
    const b = await addProject('Moving to Australia');
    const step = await addStep(a.id, 'design the logo');
    await moveStep(step.id, 'doing', null, null);
    await addStep(b.id, 'book movers');
    render(<ProjectsView today={TODAY} />);
    const cards = await screen.findAllByRole('listitem');
    expect(within(cards[0]).getByRole('link', { name: /Vonuts/ })).toHaveAttribute('href', `#project/${a.id}`);
    expect(await within(cards[0]).findByText('design the logo')).toBeInTheDocument();
    expect(await within(cards[1]).findByText('book movers')).toHaveAttribute('data-waiting', 'true');
  });

  it('creates a project and opens its board', async () => {
    const user = userEvent.setup();
    render(<ProjectsView today={TODAY} />);
    await user.type(screen.getByRole('textbox', { name: 'New project' }), 'Vonuts{Enter}');
    const [p] = await db.projects.toArray();
    expect(p.name).toBe('Vonuts');
    expect(window.location.hash).toBe(`#project/${p.id}`);
  });

  it('ignores an empty name', async () => {
    const user = userEvent.setup();
    render(<ProjectsView today={TODAY} />);
    await user.type(screen.getByRole('textbox', { name: 'New project' }), '   {Enter}');
    expect(await db.projects.count()).toBe(0);
  });

  it('keeps archived projects folded at the bottom, with Restore', async () => {
    const user = userEvent.setup();
    const p = await addProject('Old thing');
    await archiveProject(p.id);
    render(<ProjectsView today={TODAY} />);
    const archive = await screen.findByText('Archive (1)');
    await user.click(archive);
    await user.click(screen.getByRole('button', { name: 'Restore Old thing' }));
    expect((await db.projects.get(p.id))!.archived).toBe(false);
  });

  it('shows a reorder handle on mouse devices only', async () => {
    await addProject('Vonuts');
    const { unmount } = render(<ProjectsView today={TODAY} />);
    expect(await screen.findByRole('button', { name: 'Reorder Vonuts' })).toBeInTheDocument();
    unmount();
    mockPointerCoarse(true);
    render(<ProjectsView today={TODAY} />);
    await screen.findByText('Vonuts');
    expect(screen.queryByRole('button', { name: 'Reorder Vonuts' })).toBeNull();
  });
});
