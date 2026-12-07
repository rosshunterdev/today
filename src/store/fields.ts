import { db } from './db';
import type { Field } from '../model';
import { nowIso } from './tasks';

const live = async (): Promise<Field[]> => (await db.fields.toArray()).filter((f) => !f.deleted);

// Reading order: top to bottom, then left to right; the id breaks ties so every device agrees (D-049).
export const readingOrder = (a: Field, b: Field): number =>
  a.layout.y - b.layout.y || a.layout.x - b.layout.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export const listFields = async (): Promise<Field[]> => (await live()).sort(readingOrder);
export const listLineFields = async (): Promise<Field[]> => (await listFields()).filter((f) => f.kind === 'lines');
export const getField = (id: string) => db.fields.get(id);

// What a field is called on screen and to screen readers: its title, or "Untitled".
export const fieldTitle = (f: Pick<Field, 'title'>): string => f.title.trim() || 'Untitled';

// A new field of lines, 5 wide and 8 rows tall, under the lowest tile reaching into the right-hand columns.
// Read-then-write in one transaction, so two quick adds can't land in the same place. PR 2's board places it in
// the first free space instead.
export function addField(title = ''): Promise<Field> {
  return db.transaction('rw', db.fields, async () => {
    const right = (await live()).filter((f) => f.layout.x + f.layout.w > 7);
    const y = Math.max(0, ...right.map((f) => f.layout.y + f.layout.h));
    const now = nowIso();
    const field: Field = { id: crypto.randomUUID(), title, kind: 'lines', layout: { x: 7, y, w: 5, h: 8 }, createdAt: now, updatedAt: now, deleted: false };
    await db.fields.add(field);
    return field;
  });
}

export async function renameField(id: string, title: string): Promise<void> {
  await db.fields.update(id, { title, updatedAt: nowIso() });
}

// The field and its lines go to the bin in one write. Today can't be deleted. Returns the ids of the lines binned,
// for the undo; null when nothing was deleted. This week has no lines of its own: its goals stay stored.
export function deleteField(id: string): Promise<string[] | null> {
  return db.transaction('rw', db.fields, db.tasks, async () => {
    const field = await db.fields.get(id);
    if (!field || field.deleted || field.kind === 'today') return null;
    const now = nowIso();
    const lines = (await db.tasks.where('fieldId').equals(id).toArray()).filter((t) => !t.deleted && t.day == null);
    await db.fields.update(id, { deleted: true, updatedAt: now });
    for (const t of lines) await db.tasks.update(t.id, { deleted: true, updatedAt: now });
    return lines.map((t) => t.id);
  });
}

// The undo for deleteField: the field and the lines it took, back as they were (their positions never changed).
export function restoreField(id: string, lineIds: string[]): Promise<void> {
  return db.transaction('rw', db.fields, db.tasks, async () => {
    const now = nowIso();
    await db.fields.update(id, { deleted: false, updatedAt: now });
    for (const lineId of lineIds) await db.tasks.update(lineId, { deleted: false, updatedAt: now });
  });
}
