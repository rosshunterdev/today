import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DndContext, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { listField, moveOnPage, setDone } from '../store/tasks';
import { roleOf } from '../order/groups';
import { FIELD_ID } from '../board/defaults';
import { pageLineToTodayEnd } from '../store/pages';
import { BIN_ID, collide, fieldList } from '../order/drop';
import { neighboursAfterMove } from '../order/reorder';
import { NotebookPage } from './NotebookPage';
import { Bin } from './Bin';
import { useBin } from './useBin';
import { LineDragOverlay, liftedOf, useLineSensors, type Lifted } from './DragBoard';

// Admin: jobs with no day and no project. Pulled onto today with >; crossed off, a job is filed under today.
export function AdminView({ today }: { today: string }) {
  const jobs = useLiveQuery(() => listField(FIELD_ID.admin), []) ?? [];
  const ids = jobs.map((t) => t.id);
  const { bin, fileDone } = useBin();
  const sensors = useLineSensors();
  const [lifted, setLifted] = useState<Lifted | null>(null);

  function handleDragStart({ active }: DragStartEvent) {
    setLifted(liftedOf(active.data.current));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setLifted(null);
    if (!over) return;
    const id = String(active.id);
    const overId = String(over.id);
    if (overId === BIN_ID) {
      void bin({ from: fieldList(FIELD_ID.admin), id, text: String(active.data.current?.text ?? '') });
    } else if (overId !== id && ids.includes(overId)) {
      const { prevId, nextId } = neighboursAfterMove(ids, id, overId);
      void moveOnPage(id, prevId, nextId);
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
      <main className="page admin">
        {/* tabIndex -1: focus lands here when a job is sent to today and leaves the list. */}
        <h1 id="admin-heading" tabIndex={-1}>
          Admin
        </h1>
        <NotebookPage
          page={{ field: FIELD_ID.admin }}
          list={fieldList(FIELD_ID.admin)}
          names={{ line: 'Job', ghost: 'New job' }}
          placeholder="anything to sort out?"
          startFocus={false}
          onDone={(task) => {
            // A detail crosses off in place, staying with its group; a crossed-off line (a detail taken out with ⇤)
            // uncrosses in place. A job or a main line is filed under today with its group (D-047).
            if (task.done || roleOf(jobs, task.id) === 'detail') {
              void setDone(task.id, !task.done);
              return;
            }
            // The job leaves the list, so focus goes to the heading rather than falling to the page.
            document.getElementById('admin-heading')?.focus();
            void fileDone(task.id, today, task.text);
          }}
          onMoveToday={(task) => {
            document.getElementById('admin-heading')?.focus();
            void pageLineToTodayEnd(task.id, today);
          }}
        />
        <Bin />
      </main>
      <LineDragOverlay lifted={lifted} />
    </DndContext>
  );
}
