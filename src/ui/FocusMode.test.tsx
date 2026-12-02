// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FocusMode } from './FocusMode';
import { db } from '../store/db';
import { addStep, listSteps, moveStep } from '../store/steps';
import { toBoard } from '../project/board';

const P = 'p1';

beforeEach(async () => {
  await db.tasks.clear();
});

describe('FocusMode', () => {
  it('shows only the Doing card', async () => {
    const a = await addStep(P, 'design the logo');
    await addStep(P, 'pick a font');
    await moveStep(a.id, 'doing', null, null);
    render(<FocusMode projectId={P} onExit={() => {}} />);
    expect(await screen.findByRole('heading', { name: 'design the logo' })).toBeInTheDocument();
    expect(screen.queryByText('pick a font')).toBeNull();
  });

  it('Done crosses it off, then picking a To Do card makes it the new focus', async () => {
    const user = userEvent.setup();
    const a = await addStep(P, 'design the logo');
    await addStep(P, 'pick a font');
    await moveStep(a.id, 'doing', null, null);
    render(<FocusMode projectId={P} onExit={() => {}} />);
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    expect(toBoard(await listSteps(P)).done.map((t) => t.text)).toEqual(['design the logo']);
    await user.click(await screen.findByRole('button', { name: 'pick a font' }));
    expect(await screen.findByRole('heading', { name: 'pick a font' })).toBeInTheDocument();
    expect(toBoard(await listSteps(P)).doing.map((t) => t.text)).toEqual(['pick a font']);
  });

  it('says the board is clear when nothing is left', async () => {
    const user = userEvent.setup();
    const a = await addStep(P, 'last one');
    await moveStep(a.id, 'doing', null, null);
    render(<FocusMode projectId={P} onExit={() => {}} />);
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    expect(await screen.findByText('The board is clear.')).toBeInTheDocument();
  });

  it('Exit and Escape both leave', async () => {
    const user = userEvent.setup();
    const onExit = vi.fn();
    const a = await addStep(P, 'x');
    await moveStep(a.id, 'doing', null, null);
    render(<FocusMode projectId={P} onExit={onExit} />);
    await user.click(await screen.findByRole('button', { name: 'Exit' }));
    await user.keyboard('{Escape}');
    expect(onExit).toHaveBeenCalledTimes(2);
  });

  it('puts focus on Exit once the card has loaded', async () => {
    const a = await addStep(P, 'x');
    await moveStep(a.id, 'doing', null, null);
    render(<FocusMode projectId={P} onExit={() => {}} />);
    await screen.findByRole('heading', { name: 'x' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Exit' })).toHaveFocus());
  });

  it('after Done, moves focus to the first To Do card, or to Exit when none is left', async () => {
    const user = userEvent.setup();
    const a = await addStep(P, 'one');
    await addStep(P, 'two');
    await moveStep(a.id, 'doing', null, null);
    const { unmount } = render(<FocusMode projectId={P} onExit={() => {}} />);
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'two' })).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'two' }));
    unmount();
    await db.tasks.clear();
    const b = await addStep(P, 'last');
    await moveStep(b.id, 'doing', null, null);
    render(<FocusMode projectId={P} onExit={() => {}} />);
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    await screen.findByText('The board is clear.');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Exit' })).toHaveFocus());
  });

  it('ignores an Escape that something else already handled', async () => {
    const onExit = vi.fn();
    const a = await addStep(P, 'x');
    await moveStep(a.id, 'doing', null, null);
    render(<FocusMode projectId={P} onExit={onExit} />);
    await screen.findByRole('heading', { name: 'x' });
    const e = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    e.preventDefault();
    window.dispatchEvent(e);
    expect(onExit).not.toHaveBeenCalled();
  });
});

