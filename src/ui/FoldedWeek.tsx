import { useDndContext, useDroppable } from '@dnd-kit/core';
import { LIST_DROP_ID } from '../order/drop';

// The week folded to a strip on wide screens: click it to open the week, or drop a line on it to send the line to the week's end.
// It stands in for the week note while folded, so it takes the week list's drop id.
export function FoldedWeek({ onOpen }: { onOpen: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: LIST_DROP_ID.week, data: { list: 'week' } });
  const { active } = useDndContext();
  const from = active?.data.current?.list;
  // Week goals have no details, so the strip stays dark for a group (D-047), like the week corner.
  const group = ((active?.data.current?.details as string[] | undefined)?.length ?? 0) > 0;
  return (
    <button
      type="button"
      ref={setNodeRef}
      className="week-strip"
      aria-label="Open this week"
      data-target={from !== undefined && from !== 'week' && !group}
      data-over={isOver}
      onClick={onOpen}
    >
      <span>This week</span>
    </button>
  );
}
