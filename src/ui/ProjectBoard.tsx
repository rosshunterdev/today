import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { archiveProject, deleteProject, getProject, renameProject, setProjectNotes } from '../store/projects';
import { addStep, listSteps } from '../store/steps';
import { toBoard, type Column } from '../project/board';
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
  const name = useSyncedText(project?.name ?? '', (next) => void renameProject(id, next));
  const notes = useSyncedText(project?.notes ?? '', (next) => void setProjectNotes(id, next), true);
  const board = toBoard(steps);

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

  return (
    <main className="page board">
      <header className="board-head">
        <a className="board-back" href="#projects">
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

      <div className="board-columns" data-show={show}>
        {COLUMNS.map((c) => (
          <section key={c.id} className="board-column" data-column={c.id} aria-label={c.label}>
            <h2>{c.label}</h2>
            <ul>
              {board[c.id].map((step) => (
                <StepCard key={step.id} step={step} column={c.id} today={today} coarse={coarse} />
              ))}
            </ul>
            {c.id === 'todo' && (
              <input
                className="step-new"
                aria-label="New step"
                placeholder="+ Add a step"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void add()}
              />
            )}
          </section>
        ))}
      </div>

      <section className="board-notes" aria-label="Project notes">
        <h2>Notes</h2>
        <textarea
          aria-label="Notes"
          {...notes}
        />
      </section>
    </main>
  );
}
