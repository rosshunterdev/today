import { db } from './db';
import type { Task } from '../model';
import { positionBetween } from '../order/position';
import { toBoard, nextTask, type Column } from '../project/board';
import { listDay, nowIso } from './tasks';

export async function listSteps(projectId: string): Promise<Task[]> {
  return (await db.tasks.where('projectId').equals(projectId).toArray()).filter((t) => !t.deleted);
}

export function addStep(projectId: string, text: string): Promise<Task> {
  return db.transaction('rw', db.tasks, async () => {
    const last = toBoard(await listSteps(projectId)).todo.pop();
    const now = nowIso();
    const step: Task = {
      id: crypto.randomUUID(),
      day: null,
      text,
      done: false,
      doneAt: null,
      position: 'a0', // the server column is not null; replaced when the step is sent to a day
      indent: 0,
      mark: null,
      notes: '',
      projectId,
      stage: 'todo',
      stepPosition: positionBetween(last?.stepPosition ?? null, null),
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.tasks.add(step);
    return step;
  });
}

// One write transaction: the Doing limit and the move land together or not at all.
export function moveStep(id: string, to: Column, prevId: string | null, nextId: string | null): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const step = await db.tasks.get(id);
    if (!step || step.deleted || !step.projectId) return;
    const board = toBoard(await listSteps(step.projectId));
    const now = nowIso();
    if (to === 'doing') {
      for (const old of board.doing.filter((t) => t.id !== id)) {
        const top = board.todo.filter((t) => t.id !== id)[0];
        await db.tasks.update(old.id, {
          stage: 'todo',
          stepPosition: positionBetween(null, top?.stepPosition ?? null),
          updatedAt: now,
        });
      }
    }
    const prev = prevId ? await db.tasks.get(prevId) : undefined;
    const next = nextId ? await db.tasks.get(nextId) : undefined;
    const column = board[to].filter((t) => t.id !== id);
    // No neighbours (the Move menu) means the end of the column.
    const stepPosition =
      prevId || nextId
        ? positionBetween(prev?.stepPosition ?? null, next?.stepPosition ?? null)
        : positionBetween(column[column.length - 1]?.stepPosition ?? null, null);
    if (to === 'done') {
      await db.tasks.update(id, { done: true, doneAt: step.done ? step.doneAt : now, stepPosition, updatedAt: now });
    } else {
      await db.tasks.update(id, { done: false, doneAt: null, stage: to, stepPosition, updatedAt: now });
    }
  });
}

// The step gets today's date and a place at the end of today's page: the same row is now on both.
export function sendToToday(id: string, today: string): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const step = await db.tasks.get(id);
    if (!step || step.deleted) return;
    const last = (await listDay(today)).filter((t) => t.id !== id).pop();
    await db.tasks.update(id, { day: today, position: positionBetween(last?.position ?? null, null), updatedAt: nowIso() });
  });
}

export async function nextTasks(projectIds: string[]): Promise<Map<string, { task: Task; waiting: boolean }>> {
  const map = new Map<string, { task: Task; waiting: boolean }>();
  for (const id of projectIds) {
    const next = nextTask(toBoard(await listSteps(id)));
    if (next) map.set(id, next);
  }
  return map;
}
