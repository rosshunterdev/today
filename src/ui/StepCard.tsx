import type { Task } from '../model';
import type { Column } from '../project/board';
import { moveStep, sendToToday } from '../store/steps';
import { deleteTask, updateText } from '../store/tasks';
import { useSyncedText } from './useSyncedText';

const LABEL: Record<Column, string> = { todo: 'To Do', doing: 'Doing', done: 'Done' };

// One card on a board. The words edit in place and save on blur, like a line on Today.
export function StepCard({
  step,
  column,
  today,
  coarse,
  onFocus,
  handle,
  liRef,
  style,
  dragging,
}: {
  step: Task;
  column: Column;
  today: string;
  coarse: boolean;
  onFocus?: () => void;
  handle?: React.ReactNode; // the drag grip, on mouse devices
  liRef?: (node: HTMLLIElement | null) => void; // set by the sortable wrapper
  style?: React.CSSProperties;
  dragging?: boolean;
}) {
  const words = useSyncedText(step.text, (next) => void updateText(step.id, next));
  const onToday = step.day === today;
  return (
    <li ref={liRef} className="step-card" data-column={column} data-dragging={dragging} style={style}>
      <div className="step-row">
        {handle}
        <input
          className="step-text"
          aria-label="Step"
          {...words}
        />
        <button type="button" className="step-delete" aria-label={`Delete ${step.text}`} onClick={() => void deleteTask(step.id)}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {coarse && (
        <select
          className="step-move"
          aria-label={`Move ${step.text}`}
          value={column}
          onChange={(e) => void moveStep(step.id, e.target.value as Column, null, null)}
        >
          {(Object.keys(LABEL) as Column[]).map((c) => (
            <option key={c} value={c}>
              {LABEL[c]}
            </option>
          ))}
        </select>
      )}
      {column === 'doing' && (
        <div className="step-actions">
          {onToday ? (
            <span className="step-on-today">On today</span>
          ) : (
            <button type="button" className="pill" onClick={() => void sendToToday(step.id, today)}>
              → Today
            </button>
          )}
          <button type="button" className="pill" onClick={onFocus}>
            Focus
          </button>
        </div>
      )}
    </li>
  );
}
