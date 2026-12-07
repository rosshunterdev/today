import { closestCenter, pointerWithin, type Collision, type CollisionDetection, type UniqueIdentifier } from '@dnd-kit/core';
import { neighboursAfterMove } from './reorder';

// A field's list of lines (D-049), named by the field's id.
export type FieldList = `field:${string}`;
export type ListId = 'today' | 'tomorrow' | 'week' | FieldList;
// Where a dragged line can come from. Old page lines can be dragged out but never dropped onto.
export type LineSource = ListId | 'old';
// The corner buttons turn between today's side and the week's side on phones. Tomorrow is on today's side, so it has none.
export type CornerList = 'today' | 'week';

export const fieldList = (id: string): FieldList => `field:${id}`;
export const fieldOf = (list: string): string | null => (list.startsWith('field:') ? list.slice('field:'.length) : null);
export const listDropId = (list: ListId): string => `list:${list}`;
export const LIST_DROP_ID = { today: listDropId('today'), tomorrow: listDropId('tomorrow'), week: listDropId('week') } as const;
// The corner buttons on phones. A line dropped on one goes to the end of that list.
export const CORNER_ID: Record<CornerList, string> = { today: 'corner:today', week: 'corner:week' };
export const OLD_DROP_ID = 'list:old';
// The bin. A line dropped in it is thrown away (a soft delete, with an undo).
export const BIN_ID = 'bin';

const CORNERS = new Set<UniqueIdentifier>([CORNER_ID.today, CORNER_ID.week]);
// Lists, the old pages, corners and the bin: drop targets that aren't lines.
const isContainer = (id: UniqueIdentifier) => String(id).startsWith('list:') || CORNERS.has(id) || id === BIN_ID;

// Today's ids, Tomorrow's, the week's, and each field's, in their current order.
export type Lists = Record<'today' | 'tomorrow' | 'week', string[]> & Partial<Record<FieldList, string[]>>;

export type Drop =
  | { kind: 'none' }
  | { kind: 'reorder'; list: ListId; id: string; prevId: string | null; nextId: string | null }
  | { kind: 'transfer'; from: LineSource; to: ListId; id: string; prevId: string | null; nextId: string | null }
  | { kind: 'bin'; from: LineSource; id: string };

const NONE: Drop = { kind: 'none' };
const listsOf = (lists: Lists) => Object.keys(lists) as ListId[];

function targetOf(overId: string, lists: Lists): { list: ListId; index: number | null } | null {
  if (overId === CORNER_ID.today) return { list: 'today', index: null };
  if (overId === CORNER_ID.week) return { list: 'week', index: null };
  for (const list of listsOf(lists)) {
    if (overId === listDropId(list)) return { list, index: null };
    const index = lists[list]!.indexOf(overId);
    if (index >= 0) return { list, index };
  }
  return null;
}

// What a drop means, from the ids of each list in their current order, plus the old page lines (which can only leave).
// On a line in another list the item lands in front of it; on the list itself (or its corner) it goes last.
// Goals live in their own table, so a goal never goes into a field.
export function resolveDrop(lists: Lists, activeId: string, overId: string | null, old: string[] = []): Drop {
  const from: LineSource | undefined = old.includes(activeId) ? 'old' : listsOf(lists).find((list) => lists[list]!.includes(activeId));
  if (!from || overId === null || overId === activeId) return NONE;
  if (overId === BIN_ID) return { kind: 'bin', from, id: activeId };
  const target = targetOf(overId, lists);
  if (!target) return NONE;
  if (from === 'week' && fieldOf(target.list)) return NONE;
  const ids = lists[target.list]!;
  if (target.list === from) {
    if (target.index === null) return NONE;
    return { kind: 'reorder', list: from, id: activeId, ...neighboursAfterMove(ids, activeId, overId) };
  }
  if (target.index === null) {
    return { kind: 'transfer', from, to: target.list, id: activeId, prevId: ids[ids.length - 1] ?? null, nextId: null };
  }
  return { kind: 'transfer', from, to: target.list, id: activeId, prevId: ids[target.index - 1] ?? null, nextId: ids[target.index] };
}

// Pointer first, so the line under the finger wins over the list around it.
// The bin and the corner buttons float over the pages, so a drop on one means that, whatever lies underneath.
// Over the old pages there is no target: a drop there means nothing.
// While the pointer is on Tomorrow, the week or a field, only that list's targets count.
// A Tomorrow line let go on today's paper below Tomorrow means nothing: on paper, everything under that heading is tomorrow's.
// Off every target (blank desk) there is no target, so the drop writes nothing.
// Keyboard drags have no pointer: they use the nearest line in the item's own list.
export const collide: CollisionDetection = (args) => {
  const own = args.active.data.current?.list;
  if (!args.pointerCoordinates) {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter((c) => !isContainer(c.id) && c.data.current?.list === own),
    });
  }
  const listOf = (id: UniqueIdentifier) => args.droppableContainers.find((c) => c.id === id)?.data.current?.list as ListId | undefined;
  const within = pointerWithin(args);
  const bin = within.find((c) => c.id === BIN_ID);
  if (bin) return [bin];
  const corner = within.find((c) => CORNERS.has(c.id));
  if (corner) return [corner];
  if (within.some((c) => c.id === OLD_DROP_ID)) return [];
  // Tomorrow, the week and each field lie over a page: while the pointer is on one, only its own targets count.
  const inner = within.map((c) => (isContainer(c.id) ? listOf(c.id) : undefined)).find((list): list is ListId => list !== undefined && list !== 'today');
  const candidates: Collision[] = inner ? within.filter((c) => listOf(c.id) === inner) : within;
  const lines = candidates.filter((c) => !isContainer(c.id));
  if (lines.length > 0) return lines;
  const tomorrow = args.droppableRects.get(LIST_DROP_ID.tomorrow);
  if (own === 'tomorrow' && !inner && tomorrow && args.pointerCoordinates.y > tomorrow.bottom) return [];
  return candidates;
};
