import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { LineSource } from '../order/drop';
import { binGroup, restoreGroup } from '../store/tasks';
import { deleteGoal, restoreGoal } from '../store/goals';
import { fileFieldDone, unfileFieldDone, type FiledRow } from '../store/fieldLines';
import { deleteField, restoreField } from '../store/fields';
import { UndoSlip } from './UndoSlip';

export interface BinnedLine {
  from: LineSource;
  id: string;
  text: string;
}

export interface BinApi {
  bin: (line: BinnedLine) => Promise<void>;
  // A field: cross off a line and file it under today, with the same slip and undo.
  fileDone: (id: string, today: string, text: string) => Promise<void>;
  // A field and its lines, with the same slip and undo.
  binField: (id: string, title: string) => Promise<void>;
  undo: () => Promise<void>;
}

// How long the undo slip stays, unless the pointer or focus is on it.
export const SLIP_MS = 5000;

// Goals live in their own table; today's, Tomorrow's, Admin's and old page lines are tasks, binned with their group.
async function remove(line: BinnedLine): Promise<string[]> {
  if (line.from !== 'week') return binGroup(line.id);
  await deleteGoal(line.id);
  return [line.id];
}
const restore = (line: BinnedLine, ids: string[]) => (line.from === 'week' ? restoreGoal(line.id) : restoreGroup(ids));

type Slip =
  | { kind: 'bin'; line: BinnedLine; ids: string[] }
  | { kind: 'filed'; text: string; rows: FiledRow[] }
  | { kind: 'field'; id: string; title: string; ids: string[] };

const BinContext = createContext<BinApi | null>(null);

// The one way to throw a line away or file a done job, so each gets the undo slip.
export function BinProvider({ children }: { children: ReactNode }) {
  const [last, setLast] = useState<Slip | null>(null);
  const [paused, setPaused] = useState(false);
  const lastRef = useRef(last);
  lastRef.current = last;

  const bin = useCallback(async (line: BinnedLine) => {
    const ids = await remove(line);
    // A slip removed from under the pointer or focus never hears it leave, so each bin starts unpaused.
    setPaused(false);
    setLast({ kind: 'bin', line, ids });
  }, []);

  const fileDone = useCallback(async (id: string, today: string, text: string) => {
    const rows = await fileFieldDone(id, today);
    if (rows === null) return;
    setPaused(false);
    setLast({ kind: 'filed', text, rows });
  }, []);

  const binField = useCallback(async (id: string, title: string) => {
    const ids = await deleteField(id);
    if (ids === null) return;
    setPaused(false);
    setLast({ kind: 'field', id, title, ids });
  }, []);

  const undo = useCallback(async () => {
    const slip = lastRef.current;
    if (!slip) return;
    setLast(null);
    if (slip.kind === 'bin') await restore(slip.line, slip.ids);
    else if (slip.kind === 'filed') await unfileFieldDone(slip.rows);
    else await restoreField(slip.id, slip.ids);
  }, []);

  // Each new bin starts the count again.
  useEffect(() => {
    if (!last || paused) return;
    const timer = setTimeout(() => setLast(null), SLIP_MS);
    return () => clearTimeout(timer);
  }, [last, paused]);

  // While the slip shows, Ctrl+Z (⌘Z) brings the line back instead of undoing typing.
  useEffect(() => {
    if (!last) return;
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        void undo();
      }
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [last, undo]);

  const api = useMemo(() => ({ bin, fileDone, binField, undo }), [bin, fileDone, binField, undo]);
  return (
    <BinContext.Provider value={api}>
      {children}
      <UndoSlip
        text={!last ? null : last.kind === 'bin' ? last.line.text : last.kind === 'filed' ? last.text : last.title}
        verb={last?.kind === 'filed' ? 'done' : 'binned'}
        more={!last ? 0 : last.kind === 'bin' ? last.ids.length - 1 : last.kind === 'filed' ? last.rows.length - 1 : last.ids.length}
        onUndo={() => void undo()} onPause={setPaused} />
    </BinContext.Provider>
  );
}

export function useBin(): BinApi {
  const api = useContext(BinContext);
  if (!api) throw new Error('useBin must be used inside BinProvider');
  return api;
}
