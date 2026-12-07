import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { listDay, listField, moveOnPage, taskToDay } from '../store/tasks';
import { goalToTask, listWeek, moveGoal, taskToGoal } from '../store/goals';
import { listOldPages, pageLineToGoal } from '../store/pages';
import { listLineFields } from '../store/fields';
import { collide, fieldList, fieldOf, resolveDrop, type FieldList, type Lists } from '../order/drop';
import { useBin } from './useBin';
import { taskToField } from '../store/fieldLines';

// The sensors every page of lines uses: a short mouse move, a long press on touch, and the keyboard.
export function useLineSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

// What a lifted line shows in the overlay: its words, and a group's details (D-047).
export interface Lifted {
  text: string;
  details: string[];
}

export const liftedOf = (data: Record<string, unknown> | undefined): Lifted => ({
  text: String(data?.text ?? ''),
  details: (data?.details as string[] | undefined) ?? [],
});

// Drawn above everything, so a line can leave a scrolling list without being clipped.
// A group shows its main line, two details and how many more.
export function LineDragOverlay({ lifted }: { lifted: Lifted | null }) {
  return (
    <DragOverlay dropAnimation={null}>
      {lifted !== null && (
        <div className="line drag-overlay">
          <span className="line-text">{lifted.text}</span>
          {lifted.details.slice(0, 2).map((d, i) => (
            <span key={i} className="drag-overlay-detail">
              {d}
            </span>
          ))}
          {lifted.details.length > 2 && <span className="drag-overlay-more">+ {lifted.details.length - 2} more</span>}
        </div>
      )}
    </DragOverlay>
  );
}

// One drag context for today's page, Tomorrow, the week note, the fields and the old pages, so a line can move between them.
export function DragBoard({ day, tomorrow, week, children }: { day: string; tomorrow: string; week: string; children: ReactNode }) {
  const taskIds = useLiveQuery(async () => (await listDay(day)).map((t) => t.id), [day]) ?? [];
  const tomorrowIds = useLiveQuery(async () => (await listDay(tomorrow)).map((t) => t.id), [tomorrow]) ?? [];
  const goalIds = useLiveQuery(async () => (await listWeek(week)).map((g) => g.id), [week]) ?? [];
  const oldIds = useLiveQuery(async () => (await listOldPages(day)).flatMap((p) => p.lines.map((l) => l.id)), [day]) ?? [];
  const fieldIds =
    useLiveQuery(async () => {
      const out: Partial<Record<FieldList, string[]>> = {};
      for (const f of await listLineFields()) out[fieldList(f.id)] = (await listField(f.id)).map((t) => t.id);
      return out;
    }, []) ?? {};
  const { bin } = useBin();
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const sensors = useLineSensors();

  function handleDragStart({ active }: DragStartEvent) {
    setLifted(liftedOf(active.data.current));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setLifted(null);
    const lists: Lists = { today: taskIds, tomorrow: tomorrowIds, week: goalIds, ...fieldIds };
    const overId = over ? String(over.id) : null;
    const drop = resolveDrop(lists, String(active.id), overId, oldIds);
    // Dropped on a list or a corner rather than on a line, it goes to the end, where a lone detail stands alone.
    const end = !Object.values(lists).some((ids) => ids?.includes(overId ?? ''));
    if (drop.kind === 'bin') {
      void bin({ from: drop.from, id: drop.id, text: String(active.data.current?.text ?? '') });
    } else if (drop.kind === 'reorder') {
      void (drop.list === 'week' ? moveGoal : moveOnPage)(drop.id, drop.prevId, drop.nextId);
    } else if (drop.kind === 'transfer') {
      const { from, to, id, prevId, nextId } = drop;
      const fieldId = fieldOf(to);
      if (fieldId) {
        // A project step is refused by the store (nothing written), so it snaps back to where it was.
        void taskToField(id, fieldId, prevId, nextId, { end });
      } else if (to === 'week') {
        void (from === 'old' ? pageLineToGoal : taskToGoal)(id, week, prevId, nextId);
      } else {
        // Today and Tomorrow are both days of tasks: a goal becomes a task there, any other line moves day.
        const target = to === 'today' ? day : tomorrow;
        if (from === 'week') void goalToTask(id, target, prevId, nextId);
        else void taskToDay(id, target, prevId, nextId, { end });
      }
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collide}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setLifted(null)}
    >
      {children}
      <LineDragOverlay lifted={lifted} />
    </DndContext>
  );
}
