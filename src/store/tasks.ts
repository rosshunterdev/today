import { db } from './db';
import type { Mark, Task } from '../model';
import { byPosition, positionBetween, positionsBetween } from '../order/position';
import { detailsOf, groupOf, indexFor, kindOf, landing, placeBack, roleOf } from '../order/groups';

export const nowIso = () => new Date().toISOString();

export async function listDay(day: string): Promise<Task[]> {
  const rows = await db.tasks.where('day').equals(day).toArray();
  return rows.filter((t) => !t.deleted).sort(byPosition);
}

// Every live line from one day to another, both included: what the calendar counts.
export async function listBetween(from: string, to: string): Promise<Task[]> {
  const rows = await db.tasks.where('day').between(from, to, true, true).toArray();
  return rows.filter((t) => !t.deleted);
}

// Where a line lives: a day's page, or a field (D-049). A project step with no day lives on its board instead.
export type Page = string | { field: string };
export const pageOf = (t: Pick<Task, 'day' | 'fieldId'>): Page => t.day ?? { field: t.fieldId ?? '' };
const placeOf = (page: Page) => (typeof page === 'string' ? { day: page, fieldId: null } : { day: null, fieldId: page.field });

// A field's lines. Dexie leaves null out of indexes, so the fieldId index holds only lines that have a field.
export async function listField(fieldId: string): Promise<Task[]> {
  const rows = await db.tasks.where('fieldId').equals(fieldId).toArray();
  return rows.filter((t) => !t.deleted && t.day == null && !t.projectId).sort(byPosition);
}

// A page of lines: a day's, or a field's.
export const listPage = (page: Page): Promise<Task[]> => (typeof page === 'string' ? listDay(page) : listField(page.field));

// A free place at `position` among live lines: just before a line that already holds it.
export function freePosition(live: Task[], position: string): string {
  if (!live.some((t) => t.position === position)) return position;
  const before = live.filter((t) => t.position < position).pop();
  return positionBetween(before?.position ?? null, position);
}

// Read-then-write inside one rw transaction, so tasks added at the same moment
// (fast typing, key repeat) queue up instead of claiming the same position.
export function addTask(
  page: Page,
  opts: { afterId?: string; text?: string; indent?: 0 | 1 } = {},
): Promise<Task> {
  return db.transaction('rw', db.tasks, async () => {
    const rows = await listPage(page);
    const i = opts.afterId ? rows.findIndex((t) => t.id === opts.afterId) : -1;
    const prev = i >= 0 ? rows[i] : rows[rows.length - 1];
    const next = i >= 0 ? rows[i + 1] : undefined;
    const now = nowIso();
    const task: Task = {
      id: crypto.randomUUID(),
      ...placeOf(page),
      text: opts.text ?? '',
      done: false,
      doneAt: null,
      position: positionBetween(prev?.position ?? null, next?.position ?? null),
      indent: opts.indent ?? 0,
      mark: null,
      notes: '',
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.tasks.add(task);
    return task;
  });
}

async function patch(id: string, changes: Partial<Task>): Promise<void> {
  await db.tasks.update(id, { ...changes, updatedAt: nowIso() });
}

export const updateText = (id: string, text: string) => patch(id, { text });
export const setIndent = (id: string, indent: 0 | 1) => patch(id, { indent });
export const setMark = (id: string, mark: Mark) => patch(id, { mark });
export const setNotes = (id: string, notes: string) => patch(id, { notes });
// Crossing off a main line crosses off its open details too, all with one doneAt. Striking it again reopens the
// details that share its doneAt (the ones that stroke closed); details ticked on their own keep theirs (D-047).
// Uncrossing a project step puts it back at the top of To Do: it never pushes out the current Doing card.
export function setDone(id: string, done: boolean): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const row = await db.tasks.get(id);
    if (!row) return;
    const details = detailsOf(await listPage(pageOf(row)), id);
    const stamp = nowIso();
    if (done) {
      if (row.done) return; // a second tap before the page redraws: keep the doneAt its details share
      await setOneDone(row, true, stamp);
      for (const d of details) if (!d.done) await setOneDone(d, true, stamp);
      return;
    }
    const closed = row.done && row.doneAt !== null ? details.filter((d) => d.done && d.doneAt === row.doneAt) : [];
    await setOneDone(row, false, stamp);
    for (const d of closed) await setOneDone(d, false, stamp);
  });
}

async function setOneDone(row: Task, done: boolean, stamp: string): Promise<void> {
  if (done || !row.projectId) {
    await db.tasks.update(row.id, { done, doneAt: done ? stamp : null, updatedAt: stamp });
    return;
  }
  if (!row.done) return; // an open step is not uncrossed: a Doing card stays Doing
  await db.tasks.update(row.id, { done: false, doneAt: null, stage: 'todo', stepPosition: await topOfTodo(row.projectId, row.id), updatedAt: stamp });
}

// A place above every open To Do card of a project (leaving out one step, the one being placed).
async function topOfTodo(projectId: string, except: string): Promise<string> {
  const todo = (await db.tasks.where('projectId').equals(projectId).toArray())
    .filter((t) => !t.deleted && !t.done && t.stage !== 'doing' && t.id !== except)
    .sort((a, b) => ((a.stepPosition ?? '') < (b.stepPosition ?? '') ? -1 : 1));
  return positionBetween(null, todo[0]?.stepPosition ?? null);
}
export const deleteTask = (id: string) => patch(id, { deleted: true });

// A binned line goes back where it was. A line written since may have been given that same place,
// so then it slots in just before that line: two lines on one position would break inserts between them.
export function restoreTask(id: string): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const row = await db.tasks.get(id);
    if (!row) return;
    // A project step with no day sits only on its board: there is no page position to clash with.
    if (row.day === null && row.projectId) return patch(id, { deleted: false });
    const live = await listPage(pageOf(row));
    await patch(id, { deleted: false, position: freePosition(live, row.position) });
  });
}

// The bin: a main line goes with every detail, crossed off or not (D-047). Returns the ids binned, main line first.
export function binGroup(id: string): Promise<string[]> {
  return db.transaction('rw', db.tasks, async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted) return [];
    const group = groupOf(await listPage(pageOf(row)), id);
    const lines = group.length > 0 ? group : [row];
    const now = nowIso();
    for (const t of lines) await db.tasks.update(t.id, { deleted: true, updatedAt: now });
    return lines.map((t) => t.id);
  });
}

// The bin's undo: every line back where it was, in order, and together (placeBack), so a group comes back whole.
export function restoreGroup(ids: string[]): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const rows = (await Promise.all(ids.map((id) => db.tasks.get(id)))).filter((r): r is Task => r !== undefined);
    if (rows.length <= 1) {
      for (const r of rows) await restoreTask(r.id);
      return;
    }
    const positions = placeBack(rows.map((r) => r.position), await listPage(pageOf(rows[0])));
    const now = nowIso();
    for (const [i, r] of rows.entries()) await db.tasks.update(r.id, { deleted: false, position: positions[i], updatedAt: now });
  });
}

export function moveTask(id: string, prevId: string | null, nextId: string | null): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const prev = prevId ? await db.tasks.get(prevId) : undefined;
    const next = nextId ? await db.tasks.get(nextId) : undefined;
    await patch(id, { position: positionBetween(prev?.position ?? null, next?.position ?? null) });
  });
}

// A drag within one page (D-047). A main line takes its details along; a block never lands among another
// group's details; a lone indented line stays indented only beside a group's details. Dropped inside its own
// group, nothing moves.
export function moveOnPage(id: string, prevId: string | null, nextId: string | null): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted) return;
    const page = await listPage(pageOf(row));
    const moving = groupOf(page, id);
    if (moving.length === 0) return;
    const ids = new Set(moving.map((t) => t.id));
    if ((prevId && ids.has(prevId)) || (nextId && ids.has(nextId))) return;
    const rest = page.filter((t) => !ids.has(t.id));
    const land = landing(rest, indexFor(rest, prevId, nextId), kindOf(roleOf(page, id)!, moving.length));
    const positions = positionsBetween(rest[land.index - 1]?.position ?? null, rest[land.index]?.position ?? null, moving.length);
    const now = nowIso();
    for (const [i, t] of moving.entries()) {
      await db.tasks.update(t.id, {
        position: positions[i],
        ...(i === 0 && land.indent !== null ? { indent: land.indent } : {}),
        updatedAt: now,
      });
    }
  });
}

// The rows a move to another page takes (D-047): a main line with its open details, or the line alone.
// Crossed-off details stay where they are, a record of that day.
// `left`: the crossed-off details staying behind.
export async function movingLines(line: Task): Promise<{ rows: Task[]; kind: 'block' | 'detail'; left: Task[] }> {
  const page = await listPage(pageOf(line));
  const group = groupOf(page, line.id);
  if (group.length === 0) return { rows: [line], kind: (line.indent ?? 0) === 0 ? 'block' : 'detail', left: [] };
  const details = group.slice(1);
  return {
    rows: [group[0], ...details.filter((d) => !d.done)],
    kind: kindOf(roleOf(page, line.id)!, group.length),
    left: details.filter((d) => d.done),
  };
}

// Crossed-off details whose main line has left become ordinary lines, so they don't join the group above.
export async function releaseLeft(left: Task[]): Promise<void> {
  const now = nowIso();
  for (const d of left) await db.tasks.update(d.id, { indent: 0, updatedAt: now });
}

// Where moving rows land on a page: one position each, in order, and the indent the first row ends with.
export async function placeOn(
  page: Page,
  rows: Task[],
  kind: 'block' | 'detail',
  prevId: string | null,
  nextId: string | null,
  end: boolean,
): Promise<{ positions: string[]; indent: 0 | 1 | null }> {
  const ids = new Set(rows.map((t) => t.id));
  const target = (await listPage(page)).filter((t) => !ids.has(t.id));
  const land = landing(target, indexFor(target, prevId, nextId), kind, end);
  return {
    positions: positionsBetween(target[land.index - 1]?.position ?? null, target[land.index]?.position ?? null, rows.length),
    indent: land.indent,
  };
}

// New rows on the target page plus soft deletes of the old ones (the same shape as taskToGoal). Moved lines arrive
// open, keeping text, indent, mark and note. A crossed-off project step reopens at the top of To Do, as uncrossing
// it would: it never pushes out the current Doing card.
export async function writeMoved(rows: Task[], page: Page, place: { positions: string[]; indent: 0 | 1 | null }): Promise<Task | null> {
  const now = nowIso();
  let first: Task | null = null;
  for (const [i, row] of rows.entries()) {
    const reopened = row.projectId && row.done ? { stage: 'todo' as const, stepPosition: await topOfTodo(row.projectId, row.id) } : {};
    const task: Task = {
      ...row,
      ...reopened,
      id: crypto.randomUUID(),
      ...placeOf(page),
      notes: row.notes ?? '',
      done: false,
      doneAt: null,
      position: place.positions[i],
      indent: i === 0 && place.indent !== null ? place.indent : row.indent,
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.tasks.add(task);
    await db.tasks.update(row.id, { deleted: true, updatedAt: now });
    first ??= task;
  }
  return first;
}

// A line moved to another day, with its group (D-047), in one transaction. `end`: sent to the end of the page
// (a drop on a list or corner, or >), where a lone detail stands alone. Returns the first new row.
export function taskToDay(id: string, day: string, prevId: string | null, nextId: string | null, opts: { end?: boolean } = {}): Promise<Task | null> {
  return db.transaction('rw', db.tasks, async () => {
    const line = await db.tasks.get(id);
    if (!line || line.deleted) return null;
    const { rows, kind, left } = await movingLines(line);
    const first = await writeMoved(rows, day, await placeOn(day, rows, kind, prevId, nextId, opts.end ?? false));
    await releaseLeft(left);
    return first;
  });
}
