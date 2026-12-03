import { useDndContext, useDroppable } from '@dnd-kit/core';
import { ADMIN_TRAY_ID } from '../order/drop';

// The Admin tray beside the bin: drop a line on it to keep it for later in Admin. Like the bin, a drop target only.
export function AdminTray() {
  const { setNodeRef, isOver } = useDroppable({ id: ADMIN_TRAY_ID });
  const { active } = useDndContext();
  return (
    <div ref={setNodeRef} className="admin-tray" data-target={active !== null} data-over={isOver} aria-hidden="true">
      Admin
    </div>
  );
}
