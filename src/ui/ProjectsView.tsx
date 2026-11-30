import { useState, type FormEvent, type TouchEventHandler } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Project, Task } from '../model';
import { addProject, listArchived, listProjects, moveProject, restoreProject } from '../store/projects';
import { nextTasks } from '../store/steps';
import { hashFor } from './route';
import { usePointerCoarse } from './usePointerCoarse';

// The overview: every project in the user's order, each with its next task, so the next step is visible without opening anything.
export function ProjectsView(_props: { today: string }) {
  const projects = useLiveQuery(listProjects) ?? [];
  const archived = useLiveQuery(listArchived) ?? [];
  const ids = projects.map((p) => p.id);
  const next = useLiveQuery(() => nextTasks(ids), [ids.join()]) ?? new Map<string, { task: Task; waiting: boolean }>();
  const coarse = usePointerCoarse();
  const [name, setName] = useState('');
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function create(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const p = await addProject(trimmed);
    setName('');
    window.location.hash = hashFor({ view: 'project', id: p.id });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    const rest = ids.filter((id) => id !== active.id);
    const at = from < to ? rest.indexOf(String(over.id)) + 1 : rest.indexOf(String(over.id));
    void moveProject(String(active.id), rest[at - 1] ?? null, rest[at] ?? null);
  }

  return (
    <main className="page projects">
      <h1>Projects</h1>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className="project-list">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} next={next.get(p.id)} coarse={coarse} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <form className="new-project" onSubmit={create}>
        <input aria-label="New project" placeholder="+ New project" value={name} onChange={(e) => setName(e.target.value)} />
      </form>
      {archived.length > 0 && (
        <details className="archive">
          <summary>Archive ({archived.length})</summary>
          <ul>
            {archived.map((p) => (
              <li key={p.id}>
                <span>{p.name}</span>
                <button type="button" className="project-restore" aria-label={`Restore ${p.name}`} onClick={() => void restoreProject(p.id)}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}

function ProjectCard({ project, next, coarse }: { project: Project; next?: { task: Task; waiting: boolean }; coarse: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: project.id });
  return (
    <li
      ref={setNodeRef}
      className="project-card"
      data-dragging={isDragging}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      // On phones a long press on the card lifts it, as on Today; a plain tap still follows the link.
      onTouchStart={coarse ? (listeners?.onTouchStart as TouchEventHandler<HTMLLIElement> | undefined) : undefined}
    >
      <a className="project-link" href={hashFor({ view: 'project', id: project.id })}>
        <span className="project-name">{project.name}</span>
        {next && (
          <span className="project-next" data-waiting={next.waiting}>
            {next.task.text}
          </span>
        )}
      </a>
      {!coarse && (
        <button type="button" className="project-handle" aria-label={`Reorder ${project.name}`} {...attributes} {...listeners}>
          <span aria-hidden="true">⋮⋮</span>
        </button>
      )}
    </li>
  );
}
