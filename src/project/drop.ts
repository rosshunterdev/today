import { columnOf, type Board, type Column } from './board';

// Where a dragged card lands: within its own column it takes the place of the card it was dropped on
// (after it going down, before it going up); in another column it goes before that card, or at the end.
export function dropTarget(
  board: Board,
  activeId: string,
  over: { column: Column; id: string | null },
): { to: Column; prevId: string | null; nextId: string | null } | null {
  if (over.id === activeId) return null;
  const all = [...board.todo, ...board.doing, ...board.done];
  const active = all.find((t) => t.id === activeId);
  if (!active) return null;
  const from = columnOf(active);
  const list = board[over.column];
  const rest = list.filter((t) => t.id !== activeId);
  if (over.id === null) return { to: over.column, prevId: rest[rest.length - 1]?.id ?? null, nextId: null };
  const at = rest.findIndex((t) => t.id === over.id);
  if (at < 0) return null;
  const goingDown = from === over.column && list.findIndex((t) => t.id === activeId) < list.findIndex((t) => t.id === over.id);
  const i = goingDown ? at + 1 : at;
  return { to: over.column, prevId: rest[i - 1]?.id ?? null, nextId: rest[i]?.id ?? null };
}
