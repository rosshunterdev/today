import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import type { Field, FieldKind } from '../model';
import { addField, deleteField, fieldTitle, getField, listFields, listLineFields, renameField, restoreField } from './fields';
import { addTask, listField } from './tasks';

const T = '2026-12-07T00:00:00.000Z';
const field = (id: string, x: number, y: number, kind: FieldKind = 'lines', deleted = false): Field => ({
  id, title: id, kind, layout: { x, y, w: 5, h: 8 }, createdAt: T, updatedAt: T, deleted,
});

beforeEach(async () => {
  await Promise.all([db.fields.clear(), db.tasks.clear()]);
});

describe('fields store', () => {
  it('lists live fields in reading order: top to bottom, then left to right', async () => {
    await db.fields.bulkAdd([field('c', 7, 8), field('b', 7, 0), field('a', 0, 0, 'today'), field('gone', 0, 20, 'lines', true)]);
    expect((await listFields()).map((f) => f.id)).toEqual(['a', 'b', 'c']);
  });

  it('lists only fields of lines for the column under the week', async () => {
    await db.fields.bulkAdd([field('today', 0, 0, 'today'), field('week', 7, 0, 'week'), field('admin', 7, 8)]);
    expect((await listLineFields()).map((f) => f.id)).toEqual(['admin']);
  });

  it('adds a field of lines under the lowest tile on the right', async () => {
    await db.fields.bulkAdd([
      { ...field('today', 0, 0, 'today'), layout: { x: 0, y: 0, w: 7, h: 16 } },
      field('week', 7, 0, 'week'),
      field('admin', 7, 8),
    ]);
    const f = await addField('Support work');
    expect(f).toMatchObject({ title: 'Support work', kind: 'lines', layout: { x: 7, y: 16, w: 5, h: 8 }, deleted: false });
    expect(await getField(f.id)).toMatchObject({ title: 'Support work' });
  });

  it('renames a field and stamps it', async () => {
    await db.fields.add(field('admin', 7, 8));
    await renameField('admin', 'Life admin');
    const f = await getField('admin');
    expect(f!.title).toBe('Life admin');
    expect(f!.updatedAt > T).toBe(true);
  });

  it('shows an empty or blank title as Untitled', () => {
    expect(fieldTitle({ title: '' })).toBe('Untitled');
    expect(fieldTitle({ title: '   ' })).toBe('Untitled');
    expect(fieldTitle({ title: 'Uni' })).toBe('Uni');
  });

  it('deletes a field with its lines, and the undo brings both back in order', async () => {
    await db.fields.add(field('support', 7, 16));
    const a = await addTask({ field: 'support' }, { text: 'roster' });
    const b = await addTask({ field: 'support' }, { text: 'timesheet' });
    const ids = await deleteField('support');
    expect([...ids!].sort()).toEqual([a.id, b.id].sort());
    expect(await listLineFields()).toEqual([]);
    expect(await listField('support')).toEqual([]);
    await restoreField('support', ids!);
    expect((await getField('support'))!.deleted).toBe(false);
    expect((await listField('support')).map((t) => t.text)).toEqual(['roster', 'timesheet']);
  });

  it('never deletes Today', async () => {
    await db.fields.add(field('today', 0, 0, 'today'));
    expect(await deleteField('today')).toBeNull();
    expect((await getField('today'))!.deleted).toBe(false);
  });

  it('removes This week, which has no lines of its own', async () => {
    await db.fields.add(field('week', 7, 0, 'week'));
    expect(await deleteField('week')).toEqual([]);
    expect((await getField('week'))!.deleted).toBe(true);
  });
});
