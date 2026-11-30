import { describe, it, expect } from 'vitest';
import { dropTarget } from './drop';
import { toBoard } from './board';
import { makeTask } from '../test/factories';

const s = (id: string, stage: 'todo' | 'doing', pos: string, done = false) =>
  makeTask({ id, day: null, projectId: 'p1', stage, stepPosition: pos, done });

const board = toBoard([s('a', 'todo', 'a0'), s('b', 'todo', 'a1'), s('c', 'todo', 'a2'), s('d', 'doing', 'a0'), s('e', 'todo', 'a3', true)]);

describe('dropTarget', () => {
  it('dropping on a card going down lands after it', () => {
    expect(dropTarget(board, 'a', { column: 'todo', id: 'b' })).toEqual({ to: 'todo', prevId: 'b', nextId: 'c' });
  });

  it('dropping on a card going up lands before it', () => {
    expect(dropTarget(board, 'c', { column: 'todo', id: 'a' })).toEqual({ to: 'todo', prevId: null, nextId: 'a' });
  });

  it('dropping on another column’s card lands before it', () => {
    expect(dropTarget(board, 'a', { column: 'done', id: 'e' })).toEqual({ to: 'done', prevId: null, nextId: 'e' });
  });

  it('dropping on an empty part of a column lands at its end', () => {
    expect(dropTarget(board, 'd', { column: 'todo', id: null })).toEqual({ to: 'todo', prevId: 'c', nextId: null });
  });

  it('dropping on itself does nothing', () => {
    expect(dropTarget(board, 'a', { column: 'todo', id: 'a' })).toBeNull();
  });
});
