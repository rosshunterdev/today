import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import { makeTask } from '../test/factories';
import { addTask, listField, listDay, taskToDay } from './tasks';
import { fileFieldDone, taskToField, taskToFieldEnd, unfileFieldDone } from './fieldLines';

const TODAY = '2026-12-03';
const OLD = '2026-10-01T00:00:00.000Z';

beforeEach(async () => {
  await db.tasks.clear();
});

describe('admin store', () => {
  it('moves a Today line to the end of Admin, open, as a new row', async () => {
    await addTask({ field: 'admin' }, { text: 'first job' });
    const line = await addTask(TODAY, { text: 'email IRD' });
    await db.tasks.update(line.id, { done: true, doneAt: OLD, mark: 'star', notes: 'ref 123' });
    const moved = (await taskToFieldEnd(line.id, 'admin'))!;
    expect(moved.id).not.toBe(line.id);
    expect(moved).toMatchObject({ day: null, done: false, doneAt: null, mark: 'star', notes: 'ref 123', text: 'email IRD' });
    expect(moved.updatedAt > OLD).toBe(true);
    expect((await db.tasks.get(line.id))!.deleted).toBe(true);
    expect((await listField('admin')).map((t) => t.text)).toEqual(['first job', 'email IRD']);
    expect(await listDay(TODAY)).toEqual([]);
  });

  it('places a moved line between neighbours', async () => {
    const a = await addTask({ field: 'admin' }, { text: 'a' });
    const c = await addTask({ field: 'admin' }, { text: 'c' });
    const b = await addTask(TODAY, { text: 'b' });
    await taskToField(b.id, 'admin', a.id, c.id);
    expect((await listField('admin')).map((t) => t.text)).toEqual(['a', 'b', 'c']);
  });

  it('refuses a project step and a missing or deleted line', async () => {
    await db.tasks.add(makeTask({ id: 'step', day: TODAY, projectId: 'p1', stage: 'todo', stepPosition: 'a0' }));
    await db.tasks.add(makeTask({ id: 'gone', day: TODAY, deleted: true }));
    expect(await taskToFieldEnd('step', 'admin')).toBeNull();
    expect(await taskToFieldEnd('gone', 'admin')).toBeNull();
    expect(await taskToFieldEnd('nope', 'admin')).toBeNull();
    expect((await db.tasks.get('step'))!.deleted).toBe(false);
    expect(await listField('admin')).toEqual([]);
  });

  it('files a crossed-off job under the end of today in one write', async () => {
    await addTask(TODAY, { text: 'already today' });
    const job = await addTask({ field: 'admin' }, { text: 'renew rego' });
    const filed = await fileFieldDone(job.id, TODAY);
    expect(filed).toEqual([{ id: job.id, fieldId: 'admin', position: job.position, indent: 0, reopen: true }]);
    const row = (await db.tasks.get(job.id))!;
    expect(row).toMatchObject({ day: TODAY, done: true, deleted: false });
    expect(row.doneAt).not.toBeNull();
    expect(row.updatedAt >= job.updatedAt).toBe(true);
    expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['already today', 'renew rego']);
    expect(await listField('admin')).toEqual([]);
  });

  it('refuses to file a job that is no longer in Admin', async () => {
    await db.tasks.add(makeTask({ id: 'moved', day: TODAY }));
    await db.tasks.add(makeTask({ id: 'binned', day: null, fieldId: 'admin', deleted: true }));
    await db.tasks.add(makeTask({ id: 'step', day: null, fieldId: 'admin', projectId: 'p1' }));
    await db.tasks.add(makeTask({ id: 'done', day: null, fieldId: 'admin', done: true, doneAt: OLD }));
    for (const id of ['moved', 'binned', 'step', 'done', 'nope']) expect(await fileFieldDone(id, TODAY)).toBeNull();
    expect((await db.tasks.get('moved'))!.updatedAt).toBe('2026-10-01T00:00:00.000Z');
  });

  it('unfiles a job back to its Admin place, open', async () => {
    const a = await addTask({ field: 'admin' }, { text: 'a' });
    const job = await addTask({ field: 'admin' }, { text: 'job' });
    const filed = (await fileFieldDone(job.id, TODAY))!;
    await unfileFieldDone(filed);
    expect((await db.tasks.get(job.id))!).toMatchObject({ day: null, done: false, doneAt: null, position: job.position });
    expect((await listField('admin')).map((t) => t.id)).toEqual([a.id, job.id]);
    expect(await listDay(TODAY)).toEqual([]);
  });

  it('unfiles before a job that took its place meanwhile', async () => {
    const job = await addTask({ field: 'admin' }, { text: 'job' });
    const filed = (await fileFieldDone(job.id, TODAY))!;
    const newer = await addTask({ field: 'admin' }, { text: 'newer' });
    expect(newer.position).toBe(filed[0].position);
    await unfileFieldDone(filed);
    const rows = await listField('admin');
    expect(rows.map((t) => t.text)).toEqual(['job', 'newer']);
    expect(rows[0].position).not.toBe(rows[1].position);
  });

  it('does not unfile a job that was binned meanwhile', async () => {
    const job = await addTask({ field: 'admin' }, { text: 'job' });
    const filed = (await fileFieldDone(job.id, TODAY))!;
    await db.tasks.update(job.id, { deleted: true });
    await unfileFieldDone(filed);
    expect((await db.tasks.get(job.id))!.day).toBe(TODAY);
  });
});

describe('admin store: groups', () => {
  beforeEach(async () => {
    await db.tasks.clear();
  });

  it('takes a group to the end of Admin, and refuses a group holding a project step', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: TODAY, position: 'a0', text: 'A' }),
      makeTask({ id: 'a1', day: TODAY, position: 'a1', indent: 1, text: 'a1' }),
      makeTask({ id: 'S', day: TODAY, position: 'a2', text: 'S' }),
      makeTask({ id: 's1', day: TODAY, position: 'a3', indent: 1, text: 's1', projectId: 'p1', stage: 'todo', stepPosition: 'a0' }),
    ]);
    await taskToFieldEnd('A', 'admin');
    expect((await listField('admin')).map((t) => `${t.text}${t.indent ? '>' : ''}`)).toEqual(['A', 'a1>']);
    expect(await taskToFieldEnd('S', 'admin')).toBeNull();
    expect((await db.tasks.get('S'))!.deleted).toBe(false);
    expect((await db.tasks.get('s1'))!.deleted).toBe(false);
  });

  it('a lone detail sent to Admin arrives as an ordinary job', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: TODAY, position: 'a0' }),
      makeTask({ id: 'a1', day: TODAY, position: 'a1', indent: 1, text: 'a1' }),
    ]);
    await taskToFieldEnd('a1', 'admin');
    expect((await listField('admin'))[0]).toMatchObject({ text: 'a1', indent: 0 });
  });
});

describe('admin store: filing groups', () => {
  beforeEach(async () => {
    await db.tasks.clear();
  });

  it('files a whole group, crossing off open details; undo reopens only those', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: null, fieldId: 'admin', position: 'a0', text: 'A' }),
      makeTask({ id: 'a1', day: null, fieldId: 'admin', position: 'a1', indent: 1, text: 'a1', done: true, doneAt: OLD }),
      makeTask({ id: 'a2', day: null, fieldId: 'admin', position: 'a2', indent: 1, text: 'a2' }),
    ]);
    const filed = (await fileFieldDone('A', TODAY))!;
    expect((await listDay(TODAY)).map((t) => `${t.text}${t.indent ? '>' : ''}${t.done ? '✓' : ''}`)).toEqual(['A✓', 'a1>✓', 'a2>✓']);
    expect((await db.tasks.get('a2'))!.doneAt).toBe((await db.tasks.get('A'))!.doneAt);
    expect((await db.tasks.get('a1'))!.doneAt).toBe(OLD);
    await unfileFieldDone(filed);
    expect((await listField('admin')).map((t) => `${t.text}${t.done ? '✓' : ''}`)).toEqual(['A', 'a1✓', 'a2']);
  });

  it('files a loose detail alone as an ordinary line, and undo puts its indent back', async () => {
    await db.tasks.add(makeTask({ id: 'x', day: null, fieldId: 'admin', position: 'a0', indent: 1, text: 'x' }));
    const filed = (await fileFieldDone('x', TODAY))!;
    expect((await db.tasks.get('x'))!.indent).toBe(0);
    await unfileFieldDone(filed);
    expect((await db.tasks.get('x'))!.indent).toBe(1);
  });
});

describe('admin store: review fixes', () => {
  beforeEach(async () => {
    await db.tasks.clear();
  });

  it('undo puts a filed group back whole even when a new job took its first place', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'X', day: null, fieldId: 'admin', position: 'a0', text: 'X' }),
      makeTask({ id: 'M', day: null, fieldId: 'admin', position: 'a1', text: 'M' }),
      makeTask({ id: 'm1', day: null, fieldId: 'admin', position: 'a2', indent: 1, text: 'm1' }),
    ]);
    const filed = (await fileFieldDone('M', TODAY))!;
    const J = await addTask({ field: 'admin' }, { text: 'J' });
    expect(J.position).toBe('a1');
    await unfileFieldDone(filed);
    expect((await listField('admin')).map((t) => `${t.text}${t.indent ? '>' : ''}`)).toEqual(['X', 'M', 'm1>', 'J']);
  });

  it('crossed-off details left behind in Admin become ordinary jobs', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: null, fieldId: 'admin', position: 'a0', text: 'A' }),
      makeTask({ id: 'M', day: null, fieldId: 'admin', position: 'a1', text: 'M' }),
      makeTask({ id: 'm1', day: null, fieldId: 'admin', position: 'a2', indent: 1, text: 'm1', done: true, doneAt: OLD }),
    ]);
    await taskToDay('M', TODAY, null, null, { end: true });
    expect((await listField('admin')).map((t) => `${t.text}${t.indent ? '>' : ''}`)).toEqual(['A', 'm1']);
  });
});

describe('fields other than Admin', () => {
  const TODAY = '2026-12-07';

  it('moves a Today line into a named field, files it under today when crossed off, and the undo puts it back', async () => {
    const line = await addTask(TODAY, { text: 'roster for Sat' });
    const moved = await taskToFieldEnd(line.id, 'support');
    expect(moved).toMatchObject({ day: null, fieldId: 'support', text: 'roster for Sat' });
    const filed = await fileFieldDone(moved!.id, TODAY);
    expect(filed).toEqual([{ id: moved!.id, fieldId: 'support', position: moved!.position, indent: 0, reopen: true }]);
    expect(await db.tasks.get(moved!.id)).toMatchObject({ day: TODAY, fieldId: null, done: true });
    await unfileFieldDone(filed!);
    expect(await db.tasks.get(moved!.id)).toMatchObject({ day: null, fieldId: 'support', done: false });
    expect((await listField('support')).map((t) => t.text)).toEqual(['roster for Sat']);
  });

  it('files nothing for a line that is not in a field', async () => {
    const line = await addTask(TODAY, { text: 'already today' });
    expect(await fileFieldDone(line.id, TODAY)).toBeNull();
  });

  it('refuses a project step', async () => {
    await db.tasks.add(makeTask({ id: 'step', day: TODAY, projectId: 'p1', stage: 'todo', stepPosition: 'a0' }));
    expect(await taskToFieldEnd('step', 'support')).toBeNull();
    expect(await listField('support')).toEqual([]);
  });
});
