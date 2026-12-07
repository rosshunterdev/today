import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import { makeTask } from '../test/factories';
import { addTask, listField, listDay, taskToDay } from './tasks';
import { fileAdminDone, taskToAdmin, taskToAdminEnd, unfileAdminDone } from './admin';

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
    const moved = (await taskToAdminEnd(line.id))!;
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
    await taskToAdmin(b.id, a.id, c.id);
    expect((await listField('admin')).map((t) => t.text)).toEqual(['a', 'b', 'c']);
  });

  it('refuses a project step and a missing or deleted line', async () => {
    await db.tasks.add(makeTask({ id: 'step', day: TODAY, projectId: 'p1', stage: 'todo', stepPosition: 'a0' }));
    await db.tasks.add(makeTask({ id: 'gone', day: TODAY, deleted: true }));
    expect(await taskToAdminEnd('step')).toBeNull();
    expect(await taskToAdminEnd('gone')).toBeNull();
    expect(await taskToAdminEnd('nope')).toBeNull();
    expect((await db.tasks.get('step'))!.deleted).toBe(false);
    expect(await listField('admin')).toEqual([]);
  });

  it('files a crossed-off job under the end of today in one write', async () => {
    await addTask(TODAY, { text: 'already today' });
    const job = await addTask({ field: 'admin' }, { text: 'renew rego' });
    const filed = await fileAdminDone(job.id, TODAY);
    expect(filed).toEqual([{ id: job.id, position: job.position, indent: 0, reopen: true }]);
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
    await db.tasks.add(makeTask({ id: 'step', day: null, projectId: 'p1' }));
    await db.tasks.add(makeTask({ id: 'done', day: null, fieldId: 'admin', done: true, doneAt: OLD }));
    for (const id of ['moved', 'binned', 'step', 'done', 'nope']) expect(await fileAdminDone(id, TODAY)).toBeNull();
    expect((await db.tasks.get('moved'))!.updatedAt).toBe('2026-10-01T00:00:00.000Z');
  });

  it('unfiles a job back to its Admin place, open', async () => {
    const a = await addTask({ field: 'admin' }, { text: 'a' });
    const job = await addTask({ field: 'admin' }, { text: 'job' });
    const filed = (await fileAdminDone(job.id, TODAY))!;
    await unfileAdminDone(filed);
    expect((await db.tasks.get(job.id))!).toMatchObject({ day: null, done: false, doneAt: null, position: job.position });
    expect((await listField('admin')).map((t) => t.id)).toEqual([a.id, job.id]);
    expect(await listDay(TODAY)).toEqual([]);
  });

  it('unfiles before a job that took its place meanwhile', async () => {
    const job = await addTask({ field: 'admin' }, { text: 'job' });
    const filed = (await fileAdminDone(job.id, TODAY))!;
    const newer = await addTask({ field: 'admin' }, { text: 'newer' });
    expect(newer.position).toBe(filed[0].position);
    await unfileAdminDone(filed);
    const rows = await listField('admin');
    expect(rows.map((t) => t.text)).toEqual(['job', 'newer']);
    expect(rows[0].position).not.toBe(rows[1].position);
  });

  it('does not unfile a job that was binned meanwhile', async () => {
    const job = await addTask({ field: 'admin' }, { text: 'job' });
    const filed = (await fileAdminDone(job.id, TODAY))!;
    await db.tasks.update(job.id, { deleted: true });
    await unfileAdminDone(filed);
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
    await taskToAdminEnd('A');
    expect((await listField('admin')).map((t) => `${t.text}${t.indent ? '>' : ''}`)).toEqual(['A', 'a1>']);
    expect(await taskToAdminEnd('S')).toBeNull();
    expect((await db.tasks.get('S'))!.deleted).toBe(false);
    expect((await db.tasks.get('s1'))!.deleted).toBe(false);
  });

  it('a lone detail sent to Admin arrives as an ordinary job', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: TODAY, position: 'a0' }),
      makeTask({ id: 'a1', day: TODAY, position: 'a1', indent: 1, text: 'a1' }),
    ]);
    await taskToAdminEnd('a1');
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
    const filed = (await fileAdminDone('A', TODAY))!;
    expect((await listDay(TODAY)).map((t) => `${t.text}${t.indent ? '>' : ''}${t.done ? '✓' : ''}`)).toEqual(['A✓', 'a1>✓', 'a2>✓']);
    expect((await db.tasks.get('a2'))!.doneAt).toBe((await db.tasks.get('A'))!.doneAt);
    expect((await db.tasks.get('a1'))!.doneAt).toBe(OLD);
    await unfileAdminDone(filed);
    expect((await listField('admin')).map((t) => `${t.text}${t.done ? '✓' : ''}`)).toEqual(['A', 'a1✓', 'a2']);
  });

  it('files a loose detail alone as an ordinary line, and undo puts its indent back', async () => {
    await db.tasks.add(makeTask({ id: 'x', day: null, fieldId: 'admin', position: 'a0', indent: 1, text: 'x' }));
    const filed = (await fileAdminDone('x', TODAY))!;
    expect((await db.tasks.get('x'))!.indent).toBe(0);
    await unfileAdminDone(filed);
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
    const filed = (await fileAdminDone('M', TODAY))!;
    const J = await addTask({ field: 'admin' }, { text: 'J' });
    expect(J.position).toBe('a1');
    await unfileAdminDone(filed);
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
