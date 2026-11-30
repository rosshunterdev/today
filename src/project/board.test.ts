import { describe, it, expect } from 'vitest';
import { columnOf, nextTask, toBoard } from './board';
import { makeTask } from '../test/factories';

const step = (o: Parameters<typeof makeTask>[0]) => makeTask({ day: null, projectId: 'p1', ...o });

describe('board', () => {
  it('puts done steps in Done, doing in Doing, and everything else in To Do', () => {
    expect(columnOf(step({ done: true, stage: 'doing' }))).toBe('done');
    expect(columnOf(step({ stage: 'doing' }))).toBe('doing');
    expect(columnOf(step({ stage: 'todo' }))).toBe('todo');
    expect(columnOf(step({ stage: undefined }))).toBe('todo');
  });

  it('orders each column by step position and leaves deleted steps out', () => {
    const board = toBoard([
      step({ id: 'b', stage: 'todo', stepPosition: 'a2' }),
      step({ id: 'a', stage: 'todo', stepPosition: 'a1' }),
      step({ id: 'x', stage: 'todo', stepPosition: 'a0', deleted: true }),
    ]);
    expect(board.todo.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('gives the Doing card as next task, else the top To Do card as waiting, else nothing', () => {
    const doing = step({ id: 'd', stage: 'doing', stepPosition: 'a0' });
    const top = step({ id: 't', stage: 'todo', stepPosition: 'a0' });
    expect(nextTask(toBoard([doing, top]))).toEqual({ task: doing, waiting: false });
    expect(nextTask(toBoard([top]))).toEqual({ task: top, waiting: true });
    expect(nextTask(toBoard([]))).toBeNull();
  });
});
