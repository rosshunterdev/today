import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Task } from '../model';
import { archiveProject, deleteProject, getProject, renameProject, setProjectNotes } from '../store/projects';
import { addStep, listSteps, moveStep } from '../store/steps';
import { toBoard, type Column } from '../project/board';
import { dropTarget } from '../project/drop';
import { DragDotsIcon } from './icons';
import { FocusMode } from './FocusMode';
import { StepCard } from './StepCard';
import { usePointerCoarse } from './usePointerCoarse';
import { useSyncedText } from './useSyncedText';

const COLUMNS: { id: Column; label: string }[] = [
  { id: 'todo', label: 'To Do' },
  { id: 'doing', label: 'Doing' },
  { id: 'done', label: 'Done' },
];

// One project: its board (To Do / Doing / Done, one Doing card) and its notes.
// Wide screens show the three columns side by side; phones show one, picked with the tabs.
export function ProjectBoard({ id, today }: { id: string; today: string }) {
  const project = useLiveQuery(() => getProject(id), [id], null);
  const steps = useLiveQuery(() => listSteps(id), [id]) ?? [];
  const coarse = usePointerCoarse();
  const [show, setShow] = useState<Column>('doing');
  const [draft, setDraft] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [focusing, setFocusing] = useState(false);
  const [lifted, setLifted] = useState<string | null>(null); // the card being dragged
  const opener = useRef<HTMLElement | null>(null);
  const backRef = useRef<HTMLAnchorElement>(null);
  const openFocus = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null; // the Focus button that was pressed
    setFocusing(true);
  }, []);
  const closeFocus = useCallback(() => setFocusing(false), []);

  // When Focus closes, focus goes back to the Focus button. If that card has since been finished it is gone,
  // so fall back to the "← Projects" link: always on screen, and it won't raise a phone keyboard.
  useEffect(() => {
    if (focusing || !opener.current) return;
    const target = opener.current.isConnected ? opener.current : backRef.current;
    opener.current = null;
    target?.focus();
  }, [focusing]);
  const name = useSyncedText(project?.name ?? '', (next) => void renameProject(id, next));
  const notes = useSyncedText(project?.notes ?? '', (next) => void setProjectNotes(id, next), { allowEmpty: true, saveAfter: 500 });
  const board = toBoard(steps);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (project === null) return <main className="page board" />; // still loading
  if (!project || project.deleted) {
    return (
      <main className="page board">
        <p>This project isn’t here.</p>
        <a href="#projects">Back to Projects</a>
      </main>
    );
  }

  async function add() {
    const text = draft.trim();
    if (!text) return;
    await addStep(id, text);
    setDraft('');
  }

  // Deleting can't be undone, so it takes a second tap (the same pattern as binning an old page).
  async function remove() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    await deleteProject(id);
    window.location.hash = '#projects';
  }

  function onDragStart({ active }: DragStartEvent) {
    setLifted(String(active.id));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setLifted(null);
    if (!over) return;
    const column = over.data.current?.column as Column | undefined;
    if (!column) return;
    const overId = String(over.id).startsWith('column:') ? null : String(over.id);
    const target = dropTarget(board, String(active.id), { column, id: overId });
    if (target) void moveStep(String(active.id), target.to, target.prevId, target.nextId);
  }

  const columns = COLUMNS.map((c) => {
    const cards = board[c.id].map((step) =>
      coarse ? (
        <StepCard key={step.id} step={step} column={c.id} today={today} onFocus={openFocus} />
      ) : (
        <SortableStep key={step.id} step={step} column={c.id} today={today} onFocus={openFocus} />
      ),
    );
    const newStep = c.id === 'todo' && (
      <input
        className="step-new"
        aria-label="New step"
        placeholder="+ Add a step"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void add()}
      />
    );
    return coarse ? (
      <ColumnFrame key={c.id} column={c.id} label={c.label} footer={newStep}>
        {cards}
      </ColumnFrame>
    ) : (
      <SortableColumn key={c.id} column={c.id} label={c.label} ids={board[c.id].map((t) => t.id)} footer={newStep}>
        {cards}
      </SortableColumn>
    );
  });

  return (
    <main className="page board">
      <div inert={focusing}>
        <header className="board-head">
          <a ref={backRef} className="board-back" href="#projects">
            ← Projects
          </a>
          <h1>
            <input
              className="board-name"
              aria-label="Project name"
              {...name}
            />
          </h1>
          <div className="board-tools">
            <button type="button" className="pill" onClick={() => void archiveProject(id).then(() => (window.location.hash = '#projects'))}>
              Archive
            </button>
            <button
              type="button"
              className="pill board-delete"
              data-confirm={confirming}
              onClick={() => void remove()}
              onBlur={() => setConfirming(false)}
            >
              {confirming ? 'Confirm delete project' : 'Delete project'}
            </button>
          </div>
        </header>

        <div className="board-tabs" role="tablist" aria-label="Columns">
          {COLUMNS.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={show === c.id} onClick={() => setShow(c.id)}>
              {c.label}
            </button>
          ))}
      </div>

      {coarse ? (
        <div className="board-columns" data-show={show}>
          {columns}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragCancel={() => setLifted(null)}
        >
          <div className="board-columns" data-show={show}>
            {columns}
          </div>
          {/* A copy of the card follows the pointer above everything, so the panel's scroll can't clip it. */}
          <DragOverlay dropAnimation={null}>{lifted && <LiftedStep step={steps.find((s) => s.id === lifted)} />}</DragOverlay>
        </DndContext>
      )}

      <section className="board-notes" aria-label="Project notes">
        <h2>Notes</h2>
        <textarea
          aria-label="Notes"
          {...notes}
        />
      </section>
      </div>

      {focusing && <FocusMode projectId={id} onExit={closeFocus} />}
    </main>
  );
}

function ColumnFrame({
  column,
  label,
  footer,
  children,
  frameRef,
  over,
}: {
  column: Column;
  label: string;
  footer: ReactNode;
  children: ReactNode;
  frameRef?: (node: HTMLElement | null) => void;
  over?: boolean;
}) {
  return (
    <section ref={frameRef} className="board-column" data-column={column} data-over={over} aria-label={label}>
      <h2>{label}</h2>
      <ul>{children}</ul>
      {footer}
    </section>
  );
}

// A column cards can be dropped on, including when it is empty. Only used on mouse devices, inside the DndContext.
function SortableColumn({
  column,
  label,
  ids,
  footer,
  children,
}: {
  column: Column;
  label: string;
  ids: string[];
  footer: ReactNode;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: 'column:' + column, data: { column } });
  return (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      <ColumnFrame column={column} label={label} footer={footer} frameRef={setNodeRef} over={isOver}>
        {children}
      </ColumnFrame>
    </SortableContext>
  );
}

// The floating copy of a card while it is dragged: its words only, nothing to edit or press.
function LiftedStep({ step }: { step: Task | undefined }) {
  if (!step) return null;
  return (
    <div className="step-card step-overlay" aria-hidden="true">
      <div className="step-row">
        <span className="step-handle">
          <DragDotsIcon />
        </span>
        <span className="step-text">{step.text}</span>
      </div>
    </div>
  );
}

// A card that can be dragged by its grip (mouse, or Space then arrow keys).
function SortableStep({ step, column, today, onFocus }: { step: Task; column: Column; today: string; onFocus: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: step.id,
    data: { column },
  });
  return (
    <StepCard
      step={step}
      column={column}
      today={today}
      onFocus={onFocus}
      liRef={setNodeRef}
      dragging={isDragging}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      handle={
        <button type="button" className="step-handle" ref={setActivatorNodeRef} aria-label={`Reorder ${step.text}`} {...attributes} {...listeners}>
          <DragDotsIcon />
        </button>
      }
    />
  );
}
