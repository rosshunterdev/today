import { describe, it, expect, beforeEach, vi } from 'vitest';
import Dexie from 'dexie';
import { makeTask } from '../test/factories';

const V2 = { tasks: 'id, day, updatedAt', days: 'day, updatedAt', goals: 'id, week, updatedAt', weeks: 'week, updatedAt' };
const OLD = '2026-10-01T00:00:00.000Z';

// Each test seeds a v2 database, then imports a fresh copy of the app's db so it upgrades on open.
beforeEach(async () => {
  vi.resetModules();
  await Dexie.delete('today');
});

async function seedV2(days: object[], tasks: object[]) {
  const v2 = new Dexie('today');
  v2.version(2).stores(V2);
  await v2.table('days').bulkPut(days);
  await v2.table('tasks').bulkAdd(tasks);
  v2.close();
}

describe('schema v3 upgrade', () => {
  it('bins days before the last handled leftovers and keeps later unfinished days as pages', async () => {
    await seedV2(
      [{ day: '2026-10-05', leftoversDismissed: true, updatedAt: OLD }],
      [
        makeTask({ id: 'copied', day: '2026-10-02', text: 'already carried over' }),
        makeTask({ id: 'pre-trip', day: '2026-10-06', text: 'still relevant' }),
      ],
    );
    const { db } = await import('./db');
    expect(db.verno).toBe(6);
    expect(await db.days.get('2026-10-02')).toMatchObject({ binned: true });
    expect((await db.days.get('2026-10-02'))!.updatedAt > OLD).toBe(true);
    expect(await db.days.get('2026-10-06')).toBeUndefined();
    const handled = await db.days.get('2026-10-05');
    expect(handled).toMatchObject({ binned: false });
    expect(handled).not.toHaveProperty('leftoversDismissed');
    // Tasks are never touched.
    expect((await db.tasks.get('copied'))!.deleted).toBe(false);
    db.close();
  });

  it('bins nothing when leftovers were never dismissed', async () => {
    await seedV2([], [makeTask({ id: 't', day: '2026-10-02' })]);
    const { db } = await import('./db');
    expect(await db.days.count()).toBe(0);
    expect(await db.tasks.get('t')).toBeDefined();
    db.close();
  });
});

describe('schema v4 upgrade', () => {
  it('marks every existing row dirty and adds an empty meta table', async () => {
    await seedV2([{ day: '2026-10-05', leftoversDismissed: false, updatedAt: OLD }], [makeTask({ id: 't', day: '2026-10-02' })]);
    const { db } = await import('./db');
    expect(db.verno).toBe(6);
    expect(await db.tasks.get('t')).toMatchObject({ dirty: 1, syncedAt: null });
    expect(await db.days.get('2026-10-05')).toMatchObject({ dirty: 1 });
    expect(await db.meta.count()).toBe(0);
    db.close();
  });
});

const V4 = {
  tasks: 'id, day, updatedAt, dirty',
  days: 'day, updatedAt, dirty',
  goals: 'id, week, updatedAt, dirty',
  weeks: 'week, updatedAt, dirty',
  meta: 'key',
};

describe('schema v5 upgrade', () => {
  it('keeps every task and adds an empty projects table', async () => {
    const v4 = new Dexie('today');
    v4.version(4).stores(V4);
    await v4.table('tasks').bulkAdd([makeTask({ id: 'kept', day: '2026-10-02' })]);
    v4.close();

    const { db } = await import('./db');
    expect((await db.tasks.get('kept'))!.day).toBe('2026-10-02');
    expect(await db.projects.count()).toBe(0);
    expect(await db.tasks.where('projectId').equals('p1').count()).toBe(0);
    db.close();
  });

  // An older app may have pulled project steps and dropped their project columns: pull every task again once.
  it('forgets the tasks pull watermark and keeps the rest of meta', async () => {
    const v4 = new Dexie('today');
    v4.version(4).stores(V4);
    await v4.table('meta').bulkPut([
      { key: 'owner', value: 'user-1' },
      { key: 'pulled:tasks', value: '2026-11-29T00:00:00.000Z' },
      { key: 'pulled:goals', value: '2026-11-29T00:00:00.000Z' },
    ]);
    v4.close();

    const { db } = await import('./db');
    expect(await db.meta.get('pulled:tasks')).toBeUndefined();
    expect(await db.meta.get('owner')).toEqual({ key: 'owner', value: 'user-1' });
    expect(await db.meta.get('pulled:goals')).toBeDefined();
    db.close();
  });
});

const V5 = {
  tasks: 'id, day, updatedAt, dirty, projectId',
  days: 'day, updatedAt, dirty',
  goals: 'id, week, updatedAt, dirty',
  weeks: 'week, updatedAt, dirty',
  meta: 'key',
  projects: 'id, updatedAt, dirty',
};

async function seedV5(tasks: object[]) {
  const v5 = new Dexie('today');
  v5.version(5).stores(V5);
  await v5.table('tasks').bulkAdd(tasks);
  await v5.table('meta').put({ key: 'pulled:tasks', value: OLD });
  v5.close();
}

describe('schema v6 upgrade', () => {
  it('moves undated lines into an Admin field and gives Today and This week rows of their own', async () => {
    await seedV5([
      makeTask({ id: 'job', day: null, text: 'renew rego' }),
      makeTask({ id: 'step', day: null, projectId: 'p1', stage: 'todo', stepPosition: 'a0' }),
      makeTask({ id: 'dated', day: '2026-12-01' }),
    ]);
    const { db } = await import('./db');
    expect(db.verno).toBe(6);
    // Seeds carry epoch, so a real edit made on another device (a renamed Admin) is never overwritten by a default.
    const EPOCH = '1970-01-01T00:00:00.000Z';
    expect(await db.fields.get('today')).toMatchObject({ kind: 'today', title: 'Today', layout: { x: 0, y: 0, w: 7, h: 16 }, deleted: false, dirty: 1, updatedAt: EPOCH });
    expect(await db.fields.get('week')).toMatchObject({ kind: 'week', title: 'This week', layout: { x: 7, y: 0, w: 5, h: 8 }, dirty: 1, updatedAt: EPOCH });
    expect(await db.fields.get('admin')).toMatchObject({ kind: 'lines', title: 'Admin', layout: { x: 7, y: 8, w: 5, h: 8 }, dirty: 1, updatedAt: EPOCH });
    const job = await db.tasks.get('job');
    expect(job).toMatchObject({ fieldId: 'admin', dirty: 1 });
    // Just after its own last write, not now: a copy another device changed since then must still win the next sync.
    expect(job!.updatedAt).toBe('2026-10-01T00:00:00.001Z');
    expect((await db.tasks.get('step'))!.fieldId).toBeUndefined();
    expect((await db.tasks.get('dated'))!.fieldId).toBeUndefined();
    // Every task is pulled once more, in case an older version stored some without their field.
    expect(await db.meta.get('pulled:tasks')).toBeUndefined();
    db.close();
  });

  it('makes no Admin field when only project steps are undated', async () => {
    await seedV5([makeTask({ id: 'step', day: null, projectId: 'p1', stage: 'todo', stepPosition: 'a0' })]);
    const { db } = await import('./db');
    expect((await db.fields.toArray()).map((f) => f.id).sort()).toEqual(['today', 'week']);
    db.close();
  });

  // A device whose only undated rows are tombstones has no Admin jobs to move, and a tombstone is never re-stamped.
  it('makes no Admin field and leaves tombstones alone when every undated line is deleted', async () => {
    await seedV5([makeTask({ id: 'gone', day: null, deleted: true })]);
    const { db } = await import('./db');
    expect((await db.fields.toArray()).map((f) => f.id).sort()).toEqual(['today', 'week']);
    const gone = await db.tasks.get('gone');
    expect(gone!.fieldId).toBeUndefined();
    expect(gone!.updatedAt).toBe(OLD);
    db.close();
  });

  it('starts a new database with Today and This week, as epoch seeds that still go up', async () => {
    const { db } = await import('./db');
    await db.open();
    const fields = await db.fields.toArray();
    expect(fields.map((f) => f.id).sort()).toEqual(['today', 'week']);
    expect(fields.every((f) => f.updatedAt === '1970-01-01T00:00:00.000Z' && f.dirty === 1)).toBe(true);
    db.close();
  });
});
