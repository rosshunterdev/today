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
import { listDay, moveOnPage, taskToDay } from '../store/tasks';
import { goalToTask, listWeek, moveGoal, taskToGoal } from '../store/goals';
import { listOldPages, pageLineToGoal } from '../store/pages';
import { collide, resolveDrop } from '../order/drop';
import { useBin } from './useBin';
import { taskToFieldEnd } from '../store/fieldLines';
import { FIELD_ID } from '../board/defaults';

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

// One drag context for today's page, Tomorrow, the week note and the old pages, so a line can move between them.
export function DragBoard({ day, tomorrow, week, children }: { day: string; tomorrow: string; week: string; children: ReactNode }) {
  const taskIds = useLiveQuery(async () => (await listDay(day)).map((t) => t.id), [day]) ?? [];
  const tomorrowIds = useLiveQuery(async () => (await listDay(tomorrow)).map((t) => t.id), [tomorrow]) ?? [];
  const goalIds = useLiveQuery(async () => (await listWeek(week)).map((g) => g.id), [week]) ?? [];
  const oldIds = useLiveQuery(async () => (await listOldPages(day)).flatMap((p) => p.lines.map((l) => l.id)), [day]) ?? [];
  const { bin } = useBin();
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const sensors = useLineSensors();

  function handleDragStart({ active }: DragStartEvent) {
    setLifted(liftedOf(active.data.current));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setLifted(null);
    const drop = resolveDrop({ today: taskIds, tomorrow: tomorrowIds, week: goalIds }, String(active.id), over ? String(over.id) : null, oldIds);
    if (drop.kind === 'bin') {
      void bin({ from: drop.from, id: drop.id, text: String(active.data.current?.text ?? '') });
    } else if (drop.kind === 'admin') {
      // A project step is refused by the store (nothing written), so it snaps back to where it was.
      void taskToFieldEnd(drop.id, FIELD_ID.admin);
    } else if (drop.kind === 'reorder') {
      void (drop.list === 'week' ? moveGoal : moveOnPage)(drop.id, drop.prevId, drop.nextId);
    } else if (drop.kind === 'transfer') {
      const { from, to, id, prevId, nextId } = drop;
      if (to === 'week') {
        // A project step is refused by the store (nothing written), so it snaps back to where it was.
        void (from === 'old' ? pageLineToGoal : taskToGoal)(id, week, prevId, nextId);
      } else {
        // Today and Tomorrow are both days of tasks: a goal becomes a task there, any other line moves day.
        // Dropped on the list or a corner rather than on a line, it goes to the end, where a lone detail stands alone.
        const target = to === 'today' ? day : tomorrow;
        const overId = over ? String(over.id) : '';
        const end = !taskIds.includes(overId) && !tomorrowIds.includes(overId);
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
