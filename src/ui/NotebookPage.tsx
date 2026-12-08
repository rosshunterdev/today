import { useCallback, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDndContext } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { detailsOf, roles } from '../order/groups';
import { addTask, deleteTask, listPage, setDone, setIndent, setMark, setNotes, updateText, type Page } from '../store/tasks';
import { nextMark } from '../marks';
import { isHeading } from '../heading';
import { TaskLine } from './TaskLine';
import { GhostLine } from './GhostLine';
import { usePointerCoarse } from './usePointerCoarse';
import { KeyboardBar } from './KeyboardBar';
import type { Task } from '../model';
import type { FieldList } from '../order/drop';

export const GHOST = 'ghost';

// Tomorrow's lines are named apart from today's, for screen readers and so each list's lines can be found on their own.
const NAMES = {
  today: { line: 'Task', ghost: 'New task' },
  tomorrow: { line: 'Tomorrow task', ghost: 'New tomorrow task' },
};

interface NotebookPageProps {
  page: Page; // a day, or a field (D-049)
  list?: 'today' | 'tomorrow' | FieldList;
  names?: { line: string; ghost: string }; // a field's line names, which say which field
  placeholder?: string;
  // Whether the cursor starts in the writing line. Left out, it does on mouse/trackpad devices only:
  // phones can't raise the keyboard without a tap, so focusing there would only show the bar with no keyboard.
  startFocus?: boolean;
  // A field's lines file a crossed-off line under today; left out, crossing off toggles done in place.
  onDone?: (task: Task) => void;
  // A field's > on each line that isn't a heading.
  onMoveToday?: (task: Task, button: HTMLButtonElement) => void;
}

export function NotebookPage({ page, list = 'today', names, placeholder = "what's on today?", startFocus, onDone, onMoveToday }: NotebookPageProps) {
  const key = typeof page === 'string' ? page : `field:${page.field}`;
  const tasks = useLiveQuery(() => listPage(page), [key]);
  const [focusId, setFocusId] = useState<string | null>(() =>
    (startFocus ?? !window.matchMedia('(pointer: coarse)').matches) ? GHOST : null,
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [ghostIndent, setGhostIndent] = useState<0 | 1>(0);
  const clearFocus = useCallback(() => setFocusId(null), []);
  const coarse = usePointerCoarse();
  const labels = names ?? NAMES[list as 'today' | 'tomorrow'];
  const { active } = useDndContext();

  if (!tasks) return null;

  // A group's main line carries its details' words for the drag overlay; while it is lifted, they dim in place.
  const lineRoles = roles(tasks);
  const liftedDetails = new Set(active ? detailsOf(tasks, String(active.id)).map((t) => t.id) : []);

  const trackFocus = (id: string) => (focused: boolean) =>
    setActiveId((current) => (focused ? id : current === id ? null : current));

  async function handleEnter(index: number) {
    const task = tasks![index];
    if (index === tasks!.length - 1) {
      setFocusId(GHOST);
      return;
    }
    const created = await addTask(page, { afterId: task.id, indent: task.indent });
    setFocusId(created.id);
  }

  async function handleBackspaceEmpty(index: number) {
    await deleteTask(tasks![index].id);
    setFocusId(tasks![index - 1]?.id ?? GHOST);
  }

  function handleGhostBackspace() {
    const last = tasks![tasks!.length - 1];
    if (last) setFocusId(last.id);
  }

  function indentActive(indent: 0 | 1) {
    if (activeId === GHOST) setGhostIndent(indent);
    else if (activeId && !isHeading(tasks!.find((t) => t.id === activeId)?.text ?? '')) void setIndent(activeId, indent);
  }

  return (
    <>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ol className="lines">
          {tasks.map((task, i) => (
            <TaskLine
              key={task.id}
              task={task}
              list={list}
              label={labels.line}
              coarse={coarse}
              focusRequested={focusId === task.id}
              onFocusHandled={clearFocus}
              onFocusChange={trackFocus(task.id)}
              onText={(text) => void updateText(task.id, text)}
              onEnter={() => void handleEnter(i)}
              onBackspaceEmpty={() => void handleBackspaceEmpty(i)}
              onIndent={(indent) => void setIndent(task.id, indent)}
              onToggleDone={() => (onDone ? onDone(task) : void setDone(task.id, !task.done))}
              onCycleMark={() => void setMark(task.id, nextMark(task.mark))}
              onNotes={(notes) => void setNotes(task.id, notes)}
              onMoveToday={onMoveToday && !isHeading(task.text) && !task.done ? (button) => onMoveToday(task, button) : undefined}
              details={lineRoles[i] === 'main' ? detailsOf(tasks, task.id).map((t) => t.text) : undefined}
              dimmed={liftedDetails.has(task.id)}
            />
          ))}
          <GhostLine
            indent={ghostIndent}
            label={labels.ghost}
            placeholder={tasks.length === 0 ? placeholder : ''}
            focusRequested={focusId === GHOST}
            onFocusHandled={clearFocus}
            onFocusChange={trackFocus(GHOST)}
            onIndent={setGhostIndent}
            onCommit={(text) => void addTask(page, { text, indent: ghostIndent })}
            onBackspaceEmpty={handleGhostBackspace}
          />
        </ol>
      </SortableContext>
      {coarse && activeId && <KeyboardBar onIndent={indentActive} />}
    </>
  );
}
