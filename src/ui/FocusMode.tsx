import { useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listSteps, moveStep } from '../store/steps';
import { toBoard } from '../project/board';

// Everything hidden but the one Doing card. Done crosses it off; then the To Do cards are offered to pick the next.
export function FocusMode({ projectId, onExit }: { projectId: string; onExit: () => void }) {
  const steps = useLiveQuery(() => listSteps(projectId), [projectId]);
  const exitRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    exitRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onExit();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  if (!steps) return null;
  const board = toBoard(steps);
  const doing = board.doing[0];

  return (
    <div className="focus" role="dialog" aria-modal="true" aria-label="Focus">
      {doing ? (
        <>
          <h1 className="focus-task">{doing.text}</h1>
          <button type="button" className="pill focus-done" onClick={() => void moveStep(doing.id, 'done', null, null)}>
            Done
          </button>
        </>
      ) : board.todo.length > 0 ? (
        <>
          <p className="focus-ask">What’s next?</p>
          <ul className="focus-pick">
            {board.todo.map((t) => (
              <li key={t.id}>
                <button type="button" className="pill" onClick={() => void moveStep(t.id, 'doing', null, null)}>
                  {t.text}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="focus-ask">The board is clear.</p>
      )}
      <button ref={exitRef} type="button" className="focus-exit" onClick={onExit}>
        Exit
      </button>
    </div>
  );
}
