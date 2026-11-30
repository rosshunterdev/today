import type { Task } from '../model';

export type Column = 'todo' | 'doing' | 'done';

export interface Board {
  todo: Task[];
  doing: Task[];
  done: Task[];
}

// Done is the line's own crossed-off flag, so crossing a step off on Today moves it to Done here.
export function columnOf(t: Task): Column {
  if (t.done) return 'done';
  return t.stage === 'doing' ? 'doing' : 'todo';
}

// Plain code-unit comparison, as byPosition. A step written before it had a place sorts first.
export function byStep(a: Task, b: Task): number {
  const x = a.stepPosition ?? '';
  const y = b.stepPosition ?? '';
  return x < y ? -1 : x > y ? 1 : 0;
}

export function toBoard(steps: Task[]): Board {
  const board: Board = { todo: [], doing: [], done: [] };
  for (const t of [...steps].sort(byStep)) if (!t.deleted) board[columnOf(t)].push(t);
  return board;
}

export function nextTask(board: Board): { task: Task; waiting: boolean } | null {
  if (board.doing[0]) return { task: board.doing[0], waiting: false };
  if (board.todo[0]) return { task: board.todo[0], waiting: true };
  return null;
}
