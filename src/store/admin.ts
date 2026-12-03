import { db } from './db';
import type { Task } from '../model';
import { positionBetween } from '../order/position';
import { freePosition, listAdmin, listDay, nowIso } from './tasks';

// A line moved into Admin: a new open row with no day plus a soft delete of the old one, in one transaction
// (the same shape as taskToDay). A project step belongs to its board, so it is refused and nothing is written.
export function taskToAdmin(id: string, prevId: string | null, nextId: string | null): Promise<Task | null> {
  return db.transaction('rw', db.tasks, async () => {
    const line = await db.tasks.get(id);
    if (!line || line.deleted || line.projectId) return null;
    const prev = prevId ? await db.tasks.get(prevId) : undefined;
    const next = nextId ? await db.tasks.get(nextId) : undefined;
    const now = nowIso();
    const job: Task = {
      ...line,
      id: crypto.randomUUID(),
      day: null,
      notes: line.notes ?? '',
      done: false,
      doneAt: null,
      position: positionBetween(prev?.position ?? null, next?.position ?? null),
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.tasks.add(job);
    await db.tasks.update(id, { deleted: true, updatedAt: now });
    return job;
  });
}

// Dropped on the Admin tray: to the end of Admin. Read and move in one transaction, so two quick drops queue up.
export function taskToAdminEnd(id: string): Promise<Task | null> {
  return db.transaction('rw', db.tasks, async () => {
    const rows = await listAdmin();
    return taskToAdmin(id, rows[rows.length - 1]?.id ?? null, null);
  });
}

// Crossed off in Admin: done and filed at the end of today in one write, so it shows on today's page and in the
// calendar. Returns the job's Admin position for the undo, or null when the job is no longer an open Admin job.
export function fileAdminDone(id: string, today: string): Promise<string | null> {
  return db.transaction('rw', db.tasks, async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted || row.day != null || row.projectId || row.done) return null;
    const rows = await listDay(today);
    const now = nowIso();
    await db.tasks.update(id, {
      done: true,
      doneAt: now,
      day: today,
      position: positionBetween(rows[rows.length - 1]?.position ?? null, null),
      updatedAt: now,
    });
    return row.position;
  });
}

// The undo for fileAdminDone: open again, back in Admin at its old place (just before a job that took it meanwhile).
export function unfileAdminDone(id: string, position: string): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted) return;
    await db.tasks.update(id, {
      day: null,
      done: false,
      doneAt: null,
      position: freePosition(await listAdmin(), position),
      updatedAt: nowIso(),
    });
  });
}
