// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
});
