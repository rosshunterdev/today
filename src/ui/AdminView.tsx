import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DndContext, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { listAdmin, moveOnPage } from '../store/tasks';
import { pageLineToTodayEnd } from '../store/pages';
import { BIN_ID, collide } from '../order/drop';
import { neighboursAfterMove } from '../order/reorder';
import { NotebookPage } from './NotebookPage';
import { Bin } from './Bin';
import { useBin } from './useBin';
import { LineDragOverlay, useLineSensors } from './DragBoard';

// Admin: jobs with no day and no project. Pulled onto today with >; crossed off, a job is filed under today.
export function AdminView({ today }: { today: string }) {
  const ids = useLiveQuery(async () => (await listAdmin()).map((t) => t.id), []) ?? [];
  const { bin, fileDone } = useBin();
  const sensors = useLineSensors();
  const [dragText, setDragText] = useState<string | null>(null);

  function handleDragStart({ active }: DragStartEvent) {
    setDragText(String(active.data.current?.text ?? ''));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setDragText(null);
    if (!over) return;
    const id = String(active.id);
    const overId = String(over.id);
    if (overId === BIN_ID) {
      void bin({ from: 'admin', id, text: String(active.data.current?.text ?? '') });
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
      onDragCancel={() => setDragText(null)}
    >
      <main className="page admin">
        {/* tabIndex -1: focus lands here when a job is sent to today and leaves the list. */}
        <h1 id="admin-heading" tabIndex={-1}>
          Admin
        </h1>
        <NotebookPage
          day={null}
          list="admin"
          placeholder="anything to sort out?"
          startFocus={false}
          onDone={(task) => {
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
      <LineDragOverlay text={dragText} />
    </DndContext>
  );
}
