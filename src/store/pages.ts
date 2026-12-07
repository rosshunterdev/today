import { db } from './db';
import type { Goal, Task } from '../model';
import { byPosition, positionBetween } from '../order/position';
import { pageLines } from '../day/pages';
import { listPage, nowIso, pageOf, releaseLeft, taskToDay } from './tasks';
import { detailsOf } from '../order/groups';

export interface OldPage {
  day: string;
  lines: Task[];
  // Each shown main line's details, read from the whole day rather than the lines shown (D-047).
  groups: Record<string, Task[]>;
}

// Earlier days that still have lines unfinished at day end and haven't been binned, newest first.
export async function listOldPages(today: string): Promise<OldPage[]> {
  const [earlier, binned] = await Promise.all([
    db.tasks.where('day').below(today).toArray(),
    db.days.where('day').below(today).filter((r) => r.binned).primaryKeys(),
  ]);
  const skip = new Set(binned);
  const byDay = new Map<string, Task[]>();
  for (const t of earlier) {
    if (t.day === null || skip.has(t.day)) continue;
    const list = byDay.get(t.day);
    if (list) list.push(t);
    else byDay.set(t.day, [t]);
  }
  return [...byDay.keys()]
    .sort()
    .reverse()
    .map((day) => {
      const rows = byDay.get(day)!;
      const all = rows.filter((t) => !t.deleted).sort(byPosition);
      const lines = pageLines(rows, day);
      const groups: Record<string, Task[]> = {};
      for (const l of lines) {
        const details = detailsOf(all, l.id);
        if (details.length > 0) groups[l.id] = details;
      }
      return { day, lines, groups };
    })
    .filter((p) => p.lines.length > 0);
}

// A project step never becomes a goal, as in taskToGoal: null, nothing written.
export function pageLineToGoal(id: string, week: string, prevId: string | null, nextId: string | null): Promise<Goal | null> {
  return db.transaction('rw', db.tasks, db.goals, async () => {
    const line = await db.tasks.get(id);
    if (!line || line.deleted || line.projectId) return null;
    // Week goals have no details: a line with open details stays where it is; crossed-off ones stay behind (D-047).
    const details = detailsOf(await listPage(pageOf(line)), id);
    if (details.some((d) => !d.done)) return null;
    const prev = prevId ? await db.goals.get(prevId) : undefined;
    const next = nextId ? await db.goals.get(nextId) : undefined;
    const now = nowIso();
    const goal: Goal = {
      id: crypto.randomUUID(),
      week,
      text: line.text,
      notes: line.notes ?? '',
      done: false,
      doneAt: null,
      position: positionBetween(prev?.position ?? null, next?.position ?? null),
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.goals.add(goal);
    await db.tasks.update(id, { deleted: true, updatedAt: now });
    await releaseLeft(details);
    return goal;
  });
}

// The > on an old line: the same move as dropping it at the end of today, with its group, where a lone detail
// stands alone. taskToDay reads and moves in one rw transaction, so fast taps on two lines queue up instead of
// both claiming the slot after the same last line.
export const pageLineToTodayEnd = (id: string, today: string): Promise<Task | null> => taskToDay(id, today, null, null, { end: true });

export function binPage(day: string): Promise<void> {
  return db.transaction('rw', db.tasks, db.days, async () => {
    const now = nowIso();
    const lines = pageLines(await db.tasks.where('day').equals(day).toArray(), day);
    // A project step leaves the page but stays on its board, unscheduled.
    for (const line of lines) {
      await db.tasks.update(line.id, line.projectId ? { day: null, updatedAt: now } : { deleted: true, updatedAt: now });
    }
    await db.days.put({ day, binned: true, updatedAt: now });
  });
}
