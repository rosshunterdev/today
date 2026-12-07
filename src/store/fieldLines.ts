import { db } from './db';
import type { Task } from '../model';
import { positionsBetween } from '../order/position';
import { groupOf, placeBack } from '../order/groups';
import { listDay, listField, movingLines, nowIso, placeOn, releaseLeft, writeMoved } from './tasks';

// A line moved into a field, with its group (D-047), in one transaction (the same shape as taskToDay). A project step
// belongs to its board, so a group holding one is refused and nothing is written.
export function taskToField(id: string, fieldId: string, prevId: string | null, nextId: string | null, opts: { end?: boolean } = {}): Promise<Task | null> {
  return db.transaction('rw', db.tasks, async () => {
    const line = await db.tasks.get(id);
    if (!line || line.deleted || line.projectId) return null;
    const { rows, kind, left } = await movingLines(line);
    if (rows.some((r) => r.projectId)) return null;
    const page = { field: fieldId };
    const first = await writeMoved(rows, page, await placeOn(page, rows, kind, prevId, nextId, opts.end ?? false));
    await releaseLeft(left);
    return first;
  });
}

// Dropped on a field's list rather than on a line: to its end, where a lone detail stands alone.
export const taskToFieldEnd = (id: string, fieldId: string): Promise<Task | null> => taskToField(id, fieldId, null, null, { end: true });

// What the undo needs for each filed line: its field, where it sat, its indent, and whether filing crossed it off.
export interface FiledRow {
  id: string;
  fieldId: string;
  position: string;
  indent: 0 | 1;
  reopen: boolean;
}

// Crossed off in a field: the line and its details, done and filed at the end of today in one write (D-047, D-049),
// so they show on today's page and in the calendar. Open details take the line's doneAt. A loose detail files alone,
// as an ordinary line. Null when the line is no longer an open line in a field.
export function fileFieldDone(id: string, today: string): Promise<FiledRow[] | null> {
  return db.transaction('rw', db.tasks, async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted || row.day != null || row.projectId || !row.fieldId || row.done) return null;
    const fieldId = row.fieldId;
    const group = groupOf(await listField(fieldId), id);
    const lines = group.length > 0 ? group : [row];
    const rows = await listDay(today);
    const positions = positionsBetween(rows[rows.length - 1]?.position ?? null, null, lines.length);
    const now = nowIso();
    for (const [i, t] of lines.entries()) {
      await db.tasks.update(t.id, {
        done: true,
        doneAt: t.done ? t.doneAt : now,
        day: today,
        fieldId: null,
        position: positions[i],
        ...(lines.length === 1 ? { indent: 0 as const } : {}),
        updatedAt: now,
      });
    }
    return lines.map((t) => ({ id: t.id, fieldId, position: t.position, indent: t.indent, reopen: !t.done }));
  });
}

// The undo for fileFieldDone: each line back in its field at its old place, with its old indent; only the lines filing
// crossed off open again. If a line has taken a place meanwhile, the group goes back together just before it
// (placeBack). A line binned meanwhile stays binned.
export function unfileFieldDone(rows: FiledRow[]): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const back: FiledRow[] = [];
    for (const r of rows) {
      const row = await db.tasks.get(r.id);
      if (row && !row.deleted) back.push(r);
    }
    if (back.length === 0) return;
    const fieldId = back[0].fieldId;
    const positions = placeBack(back.map((r) => r.position), await listField(fieldId));
    const now = nowIso();
    for (const [i, r] of back.entries()) {
      await db.tasks.update(r.id, {
        day: null,
        fieldId,
        indent: r.indent,
        ...(r.reopen ? { done: false, doneAt: null } : {}),
        position: positions[i],
        updatedAt: now,
      });
    }
  });
}
