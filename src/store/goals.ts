import { db } from './db';
import type { Goal, Task } from '../model';
import { byPosition, positionBetween } from '../order/position';
import { listPage, nowIso, pageOf, releaseLeft } from './tasks';
import { detailsOf } from '../order/groups';
import { copyGoalForWeek, leftoversSourceWeek } from '../day/week';
import { isUnfinished } from '../day/leftovers';

export async function listWeek(week: string): Promise<Goal[]> {
  const rows = await db.goals.where('week').equals(week).toArray();
  return rows.filter((g) => !g.deleted).sort(byPosition);
}

// Read-then-write in one rw transaction, same reason as addTask: fast typing can't claim one position twice.
export function addGoal(week: string, opts: { afterId?: string; text?: string } = {}): Promise<Goal> {
  return db.transaction('rw', db.goals, async () => {
    const rows = await listWeek(week);
    const i = opts.afterId ? rows.findIndex((g) => g.id === opts.afterId) : -1;
    const prev = i >= 0 ? rows[i] : rows[rows.length - 1];
    const next = i >= 0 ? rows[i + 1] : undefined;
    const now = nowIso();
    const goal: Goal = {
      id: crypto.randomUUID(),
      week,
      text: opts.text ?? '',
      notes: '',
      done: false,
      doneAt: null,
      position: positionBetween(prev?.position ?? null, next?.position ?? null),
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.goals.add(goal);
    return goal;
  });
}

async function patch(id: string, changes: Partial<Goal>): Promise<void> {
  await db.goals.update(id, { ...changes, updatedAt: nowIso() });
}

export const updateGoalText = (id: string, text: string) => patch(id, { text });
export const setGoalDone = (id: string, done: boolean) => patch(id, { done, doneAt: done ? nowIso() : null });
export const setGoalNotes = (id: string, notes: string) => patch(id, { notes });
export const deleteGoal = (id: string) => patch(id, { deleted: true });

// Same as restoreTask: back where it was, or just before a goal written into that place since.
export function restoreGoal(id: string): Promise<void> {
  return db.transaction('rw', db.goals, async () => {
    const row = await db.goals.get(id);
    if (!row) return;
    const live = await listWeek(row.week);
    if (!live.some((g) => g.position === row.position)) return patch(id, { deleted: false });
    const before = live.filter((g) => g.position < row.position).pop();
    await patch(id, { deleted: false, position: positionBetween(before?.position ?? null, row.position) });
  });
}

export function moveGoal(id: string, prevId: string | null, nextId: string | null): Promise<void> {
  return db.transaction('rw', db.goals, async () => {
    const prev = prevId ? await db.goals.get(prevId) : undefined;
    const next = nextId ? await db.goals.get(nextId) : undefined;
    await patch(id, { position: positionBetween(prev?.position ?? null, next?.position ?? null) });
  });
}

// A moved line is a new row on the other side plus a soft delete here, in one transaction,
// so a crash can never leave it on both lists or on neither.
// A project step never becomes a goal (a goal has no project, so it would leave its board for good): null, nothing written.
export function taskToGoal(taskId: string, week: string, prevId: string | null, nextId: string | null): Promise<Goal | null> {
  return db.transaction('rw', db.tasks, db.goals, async () => {
    const task = await db.tasks.get(taskId);
    if (!task || task.deleted || task.projectId) return null;
    // Week goals have no details: a line with open details stays where it is; crossed-off ones stay behind (D-047).
    const details = detailsOf(await listPage(pageOf(task)), taskId);
    if (details.some((d) => !d.done)) return null;
    const prev = prevId ? await db.goals.get(prevId) : undefined;
    const next = nextId ? await db.goals.get(nextId) : undefined;
    const now = nowIso();
    const goal: Goal = {
      id: crypto.randomUUID(),
      week,
      text: task.text,
      notes: task.notes ?? '',
      done: task.done,
      doneAt: task.doneAt,
      position: positionBetween(prev?.position ?? null, next?.position ?? null),
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.goals.add(goal);
    await db.tasks.update(taskId, { deleted: true, updatedAt: now });
    await releaseLeft(details);
    return goal;
  });
}

export function goalToTask(goalId: string, day: string, prevId: string | null, nextId: string | null): Promise<Task | null> {
  return db.transaction('rw', db.tasks, db.goals, async () => {
    const goal = await db.goals.get(goalId);
    if (!goal || goal.deleted) return null;
    const prev = prevId ? await db.tasks.get(prevId) : undefined;
    const next = nextId ? await db.tasks.get(nextId) : undefined;
    const now = nowIso();
    const task: Task = {
      id: crypto.randomUUID(),
      day,
      text: goal.text,
      done: goal.done,
      doneAt: goal.doneAt,
      position: positionBetween(prev?.position ?? null, next?.position ?? null),
      indent: 0,
      mark: null,
      notes: goal.notes ?? '',
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.tasks.add(task);
    await db.goals.update(goalId, { deleted: true, updatedAt: now });
    return task;
  });
}

export interface WeekLeftovers {
  week: string;
  goals: Goal[];
}

export async function findWeekLeftovers(week: string): Promise<WeekLeftovers | null> {
  const record = await db.weeks.get(week);
  if (record?.leftoversDismissed) return null;
  const earlier = await db.goals.where('week').below(week).toArray();
  const source = leftoversSourceWeek(earlier, week);
  if (!source) return null;
  const goals = earlier.filter((g) => g.week === source && isUnfinished(g)).sort(byPosition);
  return { week: source, goals };
}

export async function dismissWeekLeftovers(week: string): Promise<void> {
  await db.weeks.put({ week, leftoversDismissed: true, updatedAt: nowIso() });
}

export async function bringOverGoals(week: string, ids: string[]): Promise<void> {
  await db.transaction('rw', db.goals, db.weeks, async () => {
    const sources = (await db.goals.bulkGet(ids)).filter((g): g is Goal => g !== undefined).sort(byPosition);
    const existing = await listWeek(week);
    let prev = existing[existing.length - 1]?.position ?? null;
    const now = nowIso();
    const copies = sources.map((s) => {
      prev = positionBetween(prev, null);
      return copyGoalForWeek(s, week, prev, crypto.randomUUID(), now);
    });
    await db.goals.bulkAdd(copies);
    await dismissWeekLeftovers(week);
  });
}
