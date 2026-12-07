import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { db } from './db';
import { listOldPages } from './pages';
import { makeTask } from '../test/factories';
import { listField, listPage, listDay, listBetween, addTask, updateText, setIndent, setMark, setDone, setNotes, deleteTask, moveTask, moveOnPage, restoreTask, taskToDay, binGroup, restoreGroup } from './tasks';

const DAY = '2026-10-02';
const texts = async () => (await listDay(DAY)).map((t) => t.text);

beforeEach(async () => {
  await db.tasks.clear();
  await db.days.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('tasks store', () => {
  it('keeps undated project steps off every day list', async () => {
    await addTask(DAY, { text: 'dated' });
    await db.tasks.add(makeTask({ id: 'step', day: null, projectId: 'p1', stage: 'todo', stepPosition: 'a0', text: 'undated' }));
    expect(await texts()).toEqual(['dated']);
    expect((await listBetween('2026-01-01', '2026-12-31')).map((t) => t.text)).toEqual(['dated']);
    expect(await listOldPages('2026-12-31')).toHaveLength(1);
  });

  it('lists Admin jobs: undated, no project, not deleted, in order', async () => {
    await addTask(DAY, { text: 'dated' });
    await db.tasks.add(makeTask({ id: 'step', day: null, projectId: 'p1', stage: 'todo', stepPosition: 'a0' }));
    await db.tasks.add(makeTask({ id: 'gone', day: null, fieldId: 'f1', position: 'a0', deleted: true }));
    await db.tasks.add(makeTask({ id: 'b', day: null, fieldId: 'f1', position: 'a2', text: 'second' }));
    await db.tasks.add(makeTask({ id: 'a', day: null, fieldId: 'f1', position: 'a1', text: 'first', projectId: null }));
    expect((await listField('f1')).map((t) => t.text)).toEqual(['first', 'second']);
    expect(await texts()).toEqual(['dated']);
  });

  it('adds to Admin when the day is null, after the last job', async () => {
    const one = await addTask({ field: 'f1' }, { text: 'renew rego' });
    const two = await addTask({ field: 'f1' }, { text: 'email IRD' });
    expect(one.day).toBeNull();
    expect(two.position > one.position).toBe(true);
    expect((await listField('f1')).map((t) => t.text)).toEqual(['renew rego', 'email IRD']);
  });

  it('restores a binned Admin job before a job that took its place', async () => {
    await db.tasks.add(makeTask({ id: 'binned', day: null, fieldId: 'f1', position: 'a1', deleted: true }));
    await db.tasks.add(makeTask({ id: 'newer', day: null, fieldId: 'f1', position: 'a1' }));
    await restoreTask('binned');
    const rows = await listField('f1');
    expect(rows.map((t) => t.id)).toEqual(['binned', 'newer']);
    expect(rows[0].position).not.toBe(rows[1].position);
  });

  it('restores a deleted step that has no day', async () => {
    await db.tasks.add(makeTask({ id: 'step', day: null, projectId: 'p1', deleted: true }));
    await restoreTask('step');
    expect((await db.tasks.get('step'))!.deleted).toBe(false);
  });

  it('lists the live lines between two days, both included', async () => {
    await addTask('2026-10-01', { text: 'before' });
    await addTask('2026-10-02', { text: 'first' });
    const gone = await addTask('2026-10-03', { text: 'gone' });
    await addTask('2026-10-04', { text: 'last' });
    await addTask('2026-10-05', { text: 'after' });
    await deleteTask(gone.id);
    const rows = await listBetween('2026-10-02', '2026-10-04');
    expect(rows.map((t) => t.text).sort()).toEqual(['first', 'last']);
  });

  it('appends tasks in order', async () => {
    await addTask(DAY, { text: 'a' });
    await addTask(DAY, { text: 'b' });
    expect(await texts()).toEqual(['a', 'b']);
  });

  it('gives distinct, ordered positions to tasks added at the same moment', async () => {
    await Promise.all([addTask(DAY, { text: 'a' }), addTask(DAY, { text: 'b' }), addTask(DAY, { text: 'c' })]);
    const rows = await listDay(DAY);
    expect(new Set(rows.map((t) => t.position)).size).toBe(3);
    expect(rows.map((t) => t.text)).toEqual(['a', 'b', 'c']);
  });

  it('inserts after a given task', async () => {
    const a = await addTask(DAY, { text: 'a' });
    await addTask(DAY, { text: 'c' });
    await addTask(DAY, { afterId: a.id, text: 'b', indent: 1 });
    expect(await texts()).toEqual(['a', 'b', 'c']);
    expect((await listDay(DAY))[1].indent).toBe(1);
  });

  it('lists only the given day and hides deleted tasks', async () => {
    const a = await addTask(DAY, { text: 'a' });
    await addTask('2026-10-01', { text: 'other day' });
    await addTask(DAY, { text: 'b' });
    await deleteTask(a.id);
    expect(await texts()).toEqual(['b']);
    expect((await db.tasks.get(a.id))?.deleted).toBe(true);
  });

  it('records done time and bumps updatedAt', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-02T09:00:00.000Z'));
    const a = await addTask(DAY, { text: 'a' });
    vi.setSystemTime(new Date('2026-10-02T10:00:00.000Z'));
    await setDone(a.id, true);
    let row = await db.tasks.get(a.id);
    expect(row).toMatchObject({ done: true, doneAt: '2026-10-02T10:00:00.000Z', updatedAt: '2026-10-02T10:00:00.000Z' });
    await setDone(a.id, false);
    row = await db.tasks.get(a.id);
    expect(row).toMatchObject({ done: false, doneAt: null });
  });

  it('updates text, indent and mark', async () => {
    const a = await addTask(DAY, { text: 'a' });
    await updateText(a.id, 'abc');
    await setIndent(a.id, 1);
    await setMark(a.id, 'star');
    expect(await db.tasks.get(a.id)).toMatchObject({ text: 'abc', indent: 1, mark: 'star' });
  });

  it('moves a task between two others', async () => {
    const a = await addTask(DAY, { text: 'a' });
    const b = await addTask(DAY, { text: 'b' });
    const c = await addTask(DAY, { text: 'c' });
    await moveTask(c.id, a.id, b.id);
    expect(await texts()).toEqual(['a', 'c', 'b']);
    await moveTask(a.id, b.id, null);
    expect(await texts()).toEqual(['c', 'b', 'a']);
  });

  it('restores a deleted task to its old place, bumping updatedAt', async () => {
    await addTask(DAY, { text: 'a' });
    const b = await addTask(DAY, { text: 'b' });
    await addTask(DAY, { text: 'c' });
    await deleteTask(b.id);
    expect(await texts()).toEqual(['a', 'c']);
    const deletedAt = (await db.tasks.get(b.id))!.updatedAt;
    await new Promise((r) => setTimeout(r, 5));
    await restoreTask(b.id);
    expect(await texts()).toEqual(['a', 'b', 'c']);
    expect((await db.tasks.get(b.id))!.updatedAt > deletedAt).toBe(true);
  });

  it('restores a line just before a line written into its place since, so Enter after either still works', async () => {
    await addTask(DAY, { text: 'a' });
    const b = await addTask(DAY, { text: 'b' });
    await deleteTask(b.id);
    const c = await addTask(DAY, { text: 'c' }); // takes the place b left
    await restoreTask(b.id);
    const rows = await listDay(DAY);
    expect(new Set(rows.map((t) => t.position)).size).toBe(3);
    expect(rows.map((t) => t.text)).toEqual(['a', 'b', 'c']);
    await addTask(DAY, { afterId: b.id, text: 'after b' });
    await addTask(DAY, { afterId: c.id, text: 'after c' });
    expect(await texts()).toEqual(['a', 'b', 'after b', 'c', 'after c']);
  });
});

describe('taskToDay', () => {
  const TODAY = '2026-10-22';
  const TOMORROW = '2026-10-23';

  it('moves a line to another day between neighbours, open, keeping indent, mark and note, and soft-deletes the original', async () => {
    const a = await addTask(TOMORROW, { text: 'a' });
    const b = await addTask(TOMORROW, { text: 'b', indent: 1 }); // a detail of a, so an indented line landing beside it stays indented (D-047)
    const line = await addTask(TODAY, { text: 'reply to Sam', indent: 1 });
    await setMark(line.id, 'bang');
    await setNotes(line.id, 'about the PR');
    await setDone(line.id, true);

    const moved = await taskToDay(line.id, TOMORROW, a.id, b.id);
    expect(moved).toMatchObject({ day: TOMORROW, text: 'reply to Sam', indent: 1, mark: 'bang', notes: 'about the PR', done: false, doneAt: null, deleted: false });
    expect(moved!.id).not.toBe(line.id);
    expect((await listDay(TOMORROW)).map((t) => t.text)).toEqual(['a', 'reply to Sam', 'b']);
    expect(await listDay(TODAY)).toEqual([]);
    expect((await db.tasks.get(line.id))!.deleted).toBe(true);
  });

  it('writes nothing for a line that is gone', async () => {
    const line = await addTask(TODAY, { text: 'once' });
    await taskToDay(line.id, TOMORROW, null, null);
    expect(await taskToDay(line.id, TOMORROW, null, null)).toBeNull();
    expect(await listDay(TOMORROW)).toHaveLength(1);
  });
});

describe('groups: crossing off', () => {
  async function group() {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAY, position: 'a0', text: 'Reply to Y' }),
      makeTask({ id: 'a1', day: DAY, position: 'a1', indent: 1, text: 'travel' }),
      makeTask({ id: 'a2', day: DAY, position: 'a2', indent: 1, text: 'remote' }),
      makeTask({ id: 'B', day: DAY, position: 'a3', text: 'next' }),
    ]);
  }
  const done = async (id: string) => (await db.tasks.get(id))!;

  it('crosses off a main line and its open details with one doneAt', async () => {
    await group();
    await setDone('A', true);
    const [A, a1, a2, B] = await Promise.all(['A', 'a1', 'a2', 'B'].map(done));
    expect([A.done, a1.done, a2.done, B.done]).toEqual([true, true, true, false]);
    expect(a1.doneAt).toBe(A.doneAt);
    expect(a2.doneAt).toBe(A.doneAt);
  });

  it('crosses off a detail alone', async () => {
    await group();
    await setDone('a1', true);
    expect((await done('A')).done).toBe(false);
    expect((await done('a2')).done).toBe(false);
  });

  it('re-striking reopens what the stroke closed, not details ticked on their own', async () => {
    await group();
    await db.tasks.update('a1', { done: true, doneAt: '2026-10-02T01:00:00.000Z' });
    await setDone('A', true);
    expect((await done('a2')).done).toBe(true);
    await setDone('A', false);
    expect((await done('A')).done).toBe(false);
    expect((await done('a2')).done).toBe(false);
    expect(await done('a1')).toMatchObject({ done: true, doneAt: '2026-10-02T01:00:00.000Z' });
  });

  it('still reopens a detail that was edited after the stroke', async () => {
    await group();
    await setDone('A', true);
    expect((await done('a2')).done).toBe(true);
    await updateText('a2', 'say open to remote');
    await setDone('A', false);
    expect((await done('a2')).done).toBe(false);
  });
});

describe('groups: moving within a page', () => {
  const ids = async () => (await listDay(DAY)).map((t) => `${t.id}${t.indent ? '>' : ''}`);
  beforeEach(async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAY, position: 'a0' }),
      makeTask({ id: 'a1', day: DAY, position: 'a1', indent: 1 }),
      makeTask({ id: 'a2', day: DAY, position: 'a2', indent: 1, done: true, doneAt: '2026-10-02T01:00:00.000Z' }),
      makeTask({ id: 'B', day: DAY, position: 'a3' }),
      makeTask({ id: 'b1', day: DAY, position: 'a4', indent: 1 }),
      makeTask({ id: 'C', day: DAY, position: 'a5' }),
    ]);
  });

  it('moves a main line with all its details, crossed-off ones too', async () => {
    await moveOnPage('A', 'B', 'b1'); // dnd-kit's neighbours for A dropped on B
    expect(await ids()).toEqual(['B', 'b1>', 'A', 'a1>', 'a2>', 'C']);
    expect((await db.tasks.get('a2'))!.done).toBe(true);
  });

  it('does nothing when a group is dropped inside itself', async () => {
    await moveOnPage('A', 'a1', 'a2');
    expect(await ids()).toEqual(['A', 'a1>', 'a2>', 'B', 'b1>', 'C']);
  });

  it('puts a lone line dropped among details after that group', async () => {
    await moveOnPage('C', 'B', 'b1');
    expect(await ids()).toEqual(['A', 'a1>', 'a2>', 'B', 'b1>', 'C']);
    await moveOnPage('C', 'A', 'a1');
    expect(await ids()).toEqual(['A', 'a1>', 'a2>', 'C', 'B', 'b1>']);
  });

  it('a detail joins a group beside its details, and stands alone elsewhere', async () => {
    await moveOnPage('a1', 'B', 'b1');
    expect(await ids()).toEqual(['A', 'a2>', 'B', 'a1>', 'b1>', 'C']);
    await moveOnPage('a1', 'C', null);
    expect(await ids()).toEqual(['A', 'a2>', 'B', 'b1>', 'C', 'a1']);
  });

  it('falls back to the next neighbour when the previous one has gone', async () => {
    await moveOnPage('C', 'gone', 'A');
    expect(await ids()).toEqual(['C', 'A', 'a1>', 'a2>', 'B', 'b1>']);
  });

  it('sets updatedAt on every moved row', async () => {
    await moveOnPage('A', 'B', 'b1');
    for (const id of ['A', 'a1', 'a2']) expect((await db.tasks.get(id))!.updatedAt > '2026-10-01T00:00:00.000Z').toBe(true);
  });
});

describe('groups: moving to another page', () => {
  const TOMORROW = '2026-10-03';
  const page = async (day: string) => (await listDay(day)).map((t) => `${t.text}${t.indent ? '>' : ''}`);
  beforeEach(async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAY, position: 'a0', text: 'A' }),
      makeTask({ id: 'a1', day: DAY, position: 'a1', indent: 1, text: 'a1' }),
      makeTask({ id: 'a2', day: DAY, position: 'a2', indent: 1, text: 'a2', done: true, doneAt: '2026-10-02T01:00:00.000Z' }),
      makeTask({ id: 'B', day: DAY, position: 'a3', text: 'B' }),
    ]);
  });

  it('takes a main line and its open details into an empty day, in order; crossed-off details stay', async () => {
    const first = await taskToDay('A', TOMORROW, null, null);
    expect(first!.text).toBe('A');
    expect(await page(TOMORROW)).toEqual(['A', 'a1>']);
    expect(await page(DAY)).toEqual(['a2', 'B']); // left behind as an ordinary line
    const moved = await listDay(TOMORROW);
    expect(moved[0].position < moved[1].position).toBe(true);
  });

  it('a lone detail sent to the end of a page arrives as an ordinary line', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'T', day: TOMORROW, position: 'a0', text: 'T' }),
      makeTask({ id: 't1', day: TOMORROW, position: 'a1', indent: 1, text: 't1' }),
    ]);
    await taskToDay('a1', TOMORROW, 't1', null, { end: true });
    expect(await page(TOMORROW)).toEqual(['T', 't1>', 'a1']);
  });

  it("a lone detail dropped beside a group's details joins it", async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'T', day: TOMORROW, position: 'a0', text: 'T' }),
      makeTask({ id: 't1', day: TOMORROW, position: 'a1', indent: 1, text: 't1' }),
    ]);
    await taskToDay('a1', TOMORROW, 't1', null);
    expect(await page(TOMORROW)).toEqual(['T', 't1>', 'a1>']);
  });

  it('a group dropped among details lands after that group', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'T', day: TOMORROW, position: 'a0', text: 'T' }),
      makeTask({ id: 't1', day: TOMORROW, position: 'a1', indent: 1, text: 't1' }),
      makeTask({ id: 'U', day: TOMORROW, position: 'a2', text: 'U' }),
    ]);
    await taskToDay('A', TOMORROW, 'T', 't1');
    expect(await page(TOMORROW)).toEqual(['T', 't1>', 'A', 'a1>', 'U']);
  });
});

describe('groups: the bin', () => {
  it('bins a main line with every detail and restores them all in place', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAY, position: 'a0' }),
      makeTask({ id: 'a1', day: DAY, position: 'a1', indent: 1, done: true, doneAt: '2026-10-02T01:00:00.000Z' }),
      makeTask({ id: 'B', day: DAY, position: 'a2' }),
    ]);
    expect(await binGroup('A')).toEqual(['A', 'a1']);
    expect((await listDay(DAY)).map((t) => t.id)).toEqual(['B']);
    await restoreGroup(['A', 'a1']);
    expect((await listDay(DAY)).map((t) => t.id)).toEqual(['A', 'a1', 'B']);
  });

  it('bins a detail alone', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAY, position: 'a0' }),
      makeTask({ id: 'a1', day: DAY, position: 'a1', indent: 1 }),
    ]);
    expect(await binGroup('a1')).toEqual(['a1']);
  });
});

describe('groups: review fixes', () => {
  const TOMORROW = '2026-10-03';
  const page = async (day: string) => (await listDay(day)).map((t) => `${t.id}${t.indent ? '>' : ''}${t.done ? '✓' : ''}`);

  it('crossed-off details a main line leaves behind become ordinary lines, not details of the group above', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAY, position: 'a0' }),
      makeTask({ id: 'a1', day: DAY, position: 'a1', indent: 1 }),
      makeTask({ id: 'M', day: DAY, position: 'a2' }),
      makeTask({ id: 'm1', day: DAY, position: 'a3', indent: 1, done: true, doneAt: '2026-10-02T01:00:00.000Z' }),
      makeTask({ id: 'm2', day: DAY, position: 'a4', indent: 1 }),
    ]);
    await taskToDay('M', TOMORROW, null, null);
    expect(await page(DAY)).toEqual(['A', 'a1>', 'm1✓']);
    expect((await db.tasks.get('m1'))!.updatedAt > '2026-10-01T00:00:00.000Z').toBe(true);
  });

  it('a binned group comes back whole even when a new line took its first place', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'X', day: DAY, position: 'a0' }),
      makeTask({ id: 'M', day: DAY, position: 'a1' }),
      makeTask({ id: 'm1', day: DAY, position: 'a2', indent: 1 }),
    ]);
    const ids = await binGroup('M');
    const J = await addTask(DAY, { text: 'J' }); // lands after X: exactly M's old place
    expect(J.position).toBe('a1');
    await restoreGroup(ids);
    expect(await page(DAY)).toEqual(['X', 'M', 'm1>', J.id]);
  });

  it('a double tap on a main line does not strand its details when it is struck again', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAY, position: 'a0' }),
      makeTask({ id: 'a1', day: DAY, position: 'a1', indent: 1 }),
    ]);
    await setDone('A', true);
    await new Promise((r) => setTimeout(r, 5));
    await setDone('A', true); // the second tap lands before the page redraws
    await setDone('A', false);
    expect((await db.tasks.get('a1'))!.done).toBe(false);
  });
});

describe('lines in a field', () => {
  it('lists a field’s live lines in order, leaving out other fields, days, steps and binned lines', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'b', day: null, fieldId: 'f1', position: 'a2', text: 'second' }),
      makeTask({ id: 'a', day: null, fieldId: 'f1', position: 'a1', text: 'first' }),
      makeTask({ id: 'other', day: null, fieldId: 'f2', position: 'a0' }),
      makeTask({ id: 'gone', day: null, fieldId: 'f1', position: 'a0', deleted: true }),
      makeTask({ id: 'dated', day: DAY, position: 'a0' }),
      makeTask({ id: 'step', day: null, projectId: 'p1', stage: 'todo', stepPosition: 'a0' }),
    ]);
    expect((await listField('f1')).map((t) => t.text)).toEqual(['first', 'second']);
    expect((await listPage({ field: 'f1' })).map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('writes a new line into a field, with no day', async () => {
    const one = await addTask({ field: 'f1' }, { text: 'renew rego' });
    const two = await addTask({ field: 'f1' }, { text: 'email IRD' });
    expect(one).toMatchObject({ day: null, fieldId: 'f1' });
    expect(two.position > one.position).toBe(true);
    expect((await listField('f1')).map((t) => t.text)).toEqual(['renew rego', 'email IRD']);
  });

  it('a line moved from a field to a day leaves the field', async () => {
    const job = await addTask({ field: 'f1' }, { text: 'book WOF' });
    const moved = await taskToDay(job.id, DAY, null, null, { end: true });
    expect(moved).toMatchObject({ day: DAY, fieldId: null, text: 'book WOF' });
    expect(await listField('f1')).toEqual([]);
  });

  it('crosses off, bins and brings back a group inside a field', async () => {
    const main = await addTask({ field: 'f1' }, { text: 'prepare for meeting' });
    const detail = await addTask({ field: 'f1' }, { text: 'print agenda', indent: 1 });
    await setDone(main.id, true);
    expect((await listField('f1')).map((t) => t.done)).toEqual([true, true]);
    expect(await binGroup(main.id)).toEqual([main.id, detail.id]);
    expect(await listField('f1')).toEqual([]);
    await restoreGroup([main.id, detail.id]);
    expect((await listField('f1')).map((t) => t.id)).toEqual([main.id, detail.id]);
  });

  it('reorders lines inside a field', async () => {
    const a = await addTask({ field: 'f1' }, { text: 'a' });
    const b = await addTask({ field: 'f1' }, { text: 'b' });
    await moveOnPage(b.id, null, a.id);
    expect((await listField('f1')).map((t) => t.text)).toEqual(['b', 'a']);
  });
});
