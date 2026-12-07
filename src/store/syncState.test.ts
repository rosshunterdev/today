import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import {
  applyPulled,
  claimDevice,
  countDirty,
  dirtyRows,
  getOwner,
  getWatermark,
  keepLocalLines,
  markPushed,
  removeLocalLines,
  repairFields,
  repairPositions,
  setWatermark,
  wipeLocal,
} from './syncState';
import { addTask } from './tasks';
import { EPOCH } from '../board/defaults';
import { makeGoal, makeProject, makeTask } from '../test/factories';

const T1 = '2026-10-25T01:00:00.000Z';
const T2 = '2026-10-25T02:00:00.000Z';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('applyPulled', () => {
  it('adds a row the device has never seen, clean', async () => {
    await applyPulled('tasks', [makeTask({ id: 'a', updatedAt: T1 })]);
    expect(await db.tasks.get('a')).toMatchObject({ dirty: 0, syncedAt: T1 });
  });

  it('replaces an older local row', async () => {
    await db.tasks.add(makeTask({ id: 'a', text: 'old', updatedAt: T1 }));
    await applyPulled('tasks', [makeTask({ id: 'a', text: 'new', updatedAt: T2 })]);
    expect(await db.tasks.get('a')).toMatchObject({ text: 'new', dirty: 0 });
  });

  it('keeps a newer local row, still dirty so it goes up', async () => {
    await db.tasks.add(makeTask({ id: 'a', text: 'mine', updatedAt: T2 }));
    await applyPulled('tasks', [makeTask({ id: 'a', text: 'theirs', updatedAt: T1 })]);
    expect(await db.tasks.get('a')).toMatchObject({ text: 'mine', dirty: 1 });
  });

  it('confirms a local row the server already has', async () => {
    await db.tasks.add(makeTask({ id: 'a', updatedAt: T1 }));
    await applyPulled('tasks', [makeTask({ id: 'a', updatedAt: T1 })]);
    expect(await db.tasks.get('a')).toMatchObject({ dirty: 0 });
  });

  // An old app version stored this step without the project columns it didn't know, as synced.
  it('takes the server copy of the same write, so a stripped step gets its project back', async () => {
    const stripped = makeTask({ id: 'a', day: null, updatedAt: T1 });
    await db.tasks.add({ ...stripped, syncedAt: T1 });
    const server = makeTask({ ...stripped, projectId: 'p1', stage: 'doing', stepPosition: 'a0' });
    await applyPulled('tasks', [server]);
    expect(await db.tasks.get('a')).toMatchObject({ projectId: 'p1', stage: 'doing', stepPosition: 'a0', dirty: 0, syncedAt: T1 });
  });

  it('applies a delete from another device', async () => {
    await applyPulled('tasks', [makeTask({ id: 'a', updatedAt: T1 })]);
    await applyPulled('tasks', [makeTask({ id: 'a', deleted: true, updatedAt: T2 })]);
    expect((await db.tasks.get('a'))!.deleted).toBe(true);
  });
});

describe('push bookkeeping', () => {
  it('lists dirty rows and marks them synced once pushed', async () => {
    await db.tasks.add(makeTask({ id: 'a', updatedAt: T1 }));
    const rows = await dirtyRows('tasks');
    expect(rows.map((r) => r.id)).toEqual(['a']);
    await markPushed('tasks', rows);
    expect(await dirtyRows('tasks')).toEqual([]);
  });

  it('leaves a row dirty when it was edited while the push was in flight', async () => {
    await db.tasks.add(makeTask({ id: 'a', text: 'milk', updatedAt: T1 }));
    const rows = await dirtyRows('tasks');
    await db.tasks.update('a', { text: 'oat milk', updatedAt: T2 });
    await markPushed('tasks', rows);
    expect(await db.tasks.get('a')).toMatchObject({ text: 'oat milk', dirty: 1 });
  });

  it('counts dirty rows across every table', async () => {
    await db.tasks.add(makeTask({ updatedAt: T1 }));
    await db.days.put({ day: '2026-10-25', binned: true, updatedAt: T1 });
    expect(await countDirty()).toBe(2);
  });
});

describe('watermarks', () => {
  it('remembers the newest server time pulled, per table', async () => {
    expect(await getWatermark('tasks')).toBeNull();
    await setWatermark('tasks', T1);
    expect(await getWatermark('tasks')).toBe(T1);
    expect(await getWatermark('goals')).toBeNull();
  });
});

describe('repairPositions', () => {
  it("fixes clashes on the given days and weeks as ordinary edits, and leaves deleted lines alone", async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'a', day: '2026-10-25', position: 'a0', updatedAt: T1 }),
      makeTask({ id: 'b', day: '2026-10-25', position: 'a0', updatedAt: T1 }),
      makeTask({ id: 'gone', day: '2026-10-25', position: 'a0', updatedAt: T1, deleted: true }),
    ]);
    await db.goals.bulkAdd([
      makeGoal({ id: 'g1', week: '2026-10-19', position: 'a0', updatedAt: T1 }),
      makeGoal({ id: 'g2', week: '2026-10-19', position: 'a0', updatedAt: T1 }),
    ]);
    await repairPositions(['2026-10-25'], ['2026-10-19']);
    const b = (await db.tasks.get('b'))!;
    expect(b.position > 'a0').toBe(true);
    expect(b.updatedAt > T1).toBe(true);
    expect((await db.tasks.get('gone'))!.position).toBe('a0');
    expect((await db.goals.get('g2'))!.position > 'a0').toBe(true);
  });
});

describe('repairFields', () => {
  const T = '2026-12-07T00:00:00.000Z';
  beforeEach(async () => {
    await Promise.all([db.tasks.clear(), db.fields.clear()]);
  });

  it('puts a line from an older app version (no field) into Admin, making Admin if it is missing', async () => {
    await db.tasks.add(makeTask({ id: 'old', day: null, text: 'renew rego' }));
    expect(await repairFields()).toEqual(['admin']);
    expect(await db.tasks.get('old')).toMatchObject({ fieldId: 'admin', dirty: 1 });
    expect(await db.fields.get('admin')).toMatchObject({ kind: 'lines', title: 'Admin', deleted: false });
  });

  it('gives back a field that never arrived, as Untitled', async () => {
    await db.tasks.add(makeTask({ id: 'x', day: null, fieldId: 'lost' }));
    expect(await repairFields()).toEqual(['lost']);
    expect(await db.fields.get('lost')).toMatchObject({ id: 'lost', kind: 'lines', title: '', deleted: false });
  });

  // Epoch, so a real row for the same field, from any device, always beats the stand-in.
  it('makes stand-in fields older than any real row, and dirty so they still go up', async () => {
    await db.tasks.bulkAdd([makeTask({ id: 'old', day: null }), makeTask({ id: 'x', day: null, fieldId: 'lost' })]);
    await repairFields();
    expect(await db.fields.get('admin')).toMatchObject({ updatedAt: EPOCH, dirty: 1 });
    expect(await db.fields.get('lost')).toMatchObject({ updatedAt: EPOCH, dirty: 1 });
  });

  it('bins a line whose field was deleted on another device', async () => {
    await db.fields.add({ id: 'gone', title: 'Gone', kind: 'lines', layout: { x: 7, y: 8, w: 5, h: 8 }, createdAt: T, updatedAt: T, deleted: true });
    await db.tasks.add(makeTask({ id: 'late', day: null, fieldId: 'gone' }));
    await repairFields();
    const line = (await db.tasks.get('late'))!;
    expect(line).toMatchObject({ deleted: true, dirty: 1 });
    expect(line.updatedAt > T).toBe(true);
  });

  // A restore stamps the field and its lines together; the field row may not have arrived yet.
  it('leaves a line alone when it was written at or after its field was deleted', async () => {
    await db.fields.add({ id: 'gone', title: 'Gone', kind: 'lines', layout: { x: 7, y: 8, w: 5, h: 8 }, createdAt: T, updatedAt: T, deleted: true });
    const AFTER = '2026-12-07T00:00:01.000Z';
    await db.tasks.bulkAdd([makeTask({ id: 'same', day: null, fieldId: 'gone', updatedAt: T }), makeTask({ id: 'after', day: null, fieldId: 'gone', updatedAt: AFTER })]);
    await repairFields();
    expect(await db.tasks.get('same')).toMatchObject({ deleted: false, updatedAt: T });
    expect(await db.tasks.get('after')).toMatchObject({ deleted: false, updatedAt: AFTER });
  });

  it('leaves project steps, dated lines and lines in live fields alone', async () => {
    await db.fields.add({ id: 'uni', title: 'Uni', kind: 'lines', layout: { x: 7, y: 8, w: 5, h: 8 }, createdAt: T, updatedAt: T, deleted: false });
    await db.tasks.bulkAdd([
      makeTask({ id: 'step', day: null, projectId: 'p1', stage: 'todo', stepPosition: 'a0' }),
      makeTask({ id: 'dated', day: '2026-12-07' }),
      makeTask({ id: 'ok', day: null, fieldId: 'uni' }),
    ]);
    expect(await repairFields()).toEqual([]);
    expect(await db.fields.count()).toBe(1);
  });
});

describe('device ownership', () => {
  it('claims an empty device without asking', async () => {
    expect(await claimDevice('u1')).toBe('ready');
    expect(await getOwner()).toBe('u1');
  });

  it('asks before signing in on a device that holds only projects', async () => {
    await db.projects.add(makeProject());
    expect(await claimDevice('u1')).toBe('ask');
  });

  it('asks before adding lines already on the device to an account', async () => {
    await addTask('2026-10-25', { text: 'milk' });
    expect(await claimDevice('u1')).toBe('ask');
    expect(await getOwner()).toBeNull();
  });

  it("doesn't ask again for the device's own account", async () => {
    await claimDevice('u1');
    await addTask('2026-10-25', { text: 'milk' });
    expect(await claimDevice('u1')).toBe('ready');
  });

  it('asks when someone else signs in on a device with lines', async () => {
    await claimDevice('u1');
    await addTask('2026-10-25', { text: 'milk' });
    expect(await claimDevice('u2')).toBe('ask');
  });

  it('keep: everything goes up again and pulls start over', async () => {
    const t = await addTask('2026-10-25', { text: 'milk' });
    await db.tasks.update(t.id, { syncedAt: t.updatedAt });
    await setWatermark('tasks', '2026-10-25T01:00:00.000Z');
    await keepLocalLines('u1');
    expect((await db.tasks.get(t.id))!.dirty).toBe(1);
    expect(await getWatermark('tasks')).toBeNull();
    expect(await getOwner()).toBe('u1');
  });

  it('remove: the device is emptied and claimed', async () => {
    await addTask('2026-10-25', { text: 'milk' });
    await removeLocalLines('u1');
    expect(await db.tasks.count()).toBe(0);
    expect(await getOwner()).toBe('u1');
  });

  it('wipe clears every table, the owner included', async () => {
    await addTask('2026-10-25', { text: 'milk' });
    await claimDevice('u1');
    await wipeLocal();
    expect(await db.tasks.count()).toBe(0);
    expect(await getOwner()).toBeNull();
  });
});
