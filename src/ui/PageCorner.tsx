import { useDndContext, useDroppable } from '@dnd-kit/core';
import { CORNER_ID, type CornerList } from '../order/drop';
import { useKeyboardOffset } from './useKeyboardOffset';

// A corner button on phones: tap it to turn to the other page, or drop a line on it to send the line there.
export function PageCorner({ to, label, onTurn }: { to: CornerList; label: string; onTurn: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: CORNER_ID[to], data: { list: to } });
  const { active } = useDndContext();
  const keyboard = useKeyboardOffset();
  const from = active?.data.current?.list;
  // Week goals have no details, so the week corner stays dark for a group (D-047).
  const group = ((active?.data.current?.details as string[] | undefined)?.length ?? 0) > 0;
  return (
    <button
      type="button"
      ref={setNodeRef}
      className="corner"
      data-to={to}
      data-target={from !== undefined && from !== to && !(to === 'week' && group)}
      data-over={isOver}
      // Lifted above the on-screen keyboard, like the keyboard bar.
      style={keyboard > 0 ? { translate: `0 ${-keyboard}px` } : undefined}
      onClick={onTurn}
    >
      {label}
    </button>
  );
}
