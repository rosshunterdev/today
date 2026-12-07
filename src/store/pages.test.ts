import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import { binPage, listOldPages, pageLineToGoal, pageLineToTodayEnd } from './pages';
import { addTask, deleteTask, listDay, restoreTask, setDone, setMark, taskToDay } from './tasks';
import { addGoal, listWeek } from './goals';
import { makeTask } from '../test/factories';

const TODAY = '2026-10-20';
const FRI = '2026-10-16';
const MON = '2026-10-19';
const WEEK = '2026-10-19';
const pause = () => new Promise((r) => setTimeout(r, 5));

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.days.clear(), db.goals.clear(), db.weeks.clear()]);
});

describe('listOldPages', () => {
  it('lists earlier days with unfinished lines, newest first, skipping today, binned and finished days', async () => {
    await addTask(FRI, { text: 'call bank' });
    await addTask(MON, { text: 'email Sam' });
    await addTask(TODAY, { text: 'new' });
    const done = await addTask('2026-10-15', { text: 'done on the day' });
    // Set doneAt directly: setDone would stamp the real clock, which is after that day ended.
    await db.tasks.update(done.id, { done: true, doneAt: '2026-10-15T10:00:00.000Z' });
    await addTask('2026-10-14', { text: 'binned' });
    await db.days.put({ day: '2026-10-14', binned: true, updatedAt: new Date().toISOString() });
    await addTask('2026-10-13', { text: '   ' });

    const pages = await listOldPages(TODAY);
    expect(pages.map((p) => p.day)).toEqual([MON, FRI]);
    expect(pages[0].lines.map((l) => l.text)).toEqual(['email Sam']);
  });
});

describe('moving a page line', () => {
  it('moves a line onto today between neighbours, open, with indent and mark, and soft-deletes the original', async () => {
    const a = await addTask(TODAY, { text: 'a' });
    const b = await addTask(TODAY, { text: 'b', indent: 1 }); // a detail of a, so an indented line landing beside it stays indented (D-047)
    const line = await addTask(FRI, { text: 'call bank', indent: 1 });
    await setMark(line.id, 'star');
    await setDone(line.id, true); // crossed off on the old page
    const before = (await db.tasks.get(line.id))!.updatedAt;
    await pause();

    const moved = await taskToDay(line.id, TODAY, a.id, b.id);
    expect(moved).toMatchObject({ day: TODAY, text: 'call bank', indent: 1, mark: 'star', done: false, doneAt: null });
    expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['a', 'call bank', 'b']);
    const original = (await db.tasks.get(line.id))!;
    expect(original.deleted).toBe(true);
    expect(original.updatedAt > before).toBe(true);
    expect(await listOldPages(TODAY)).toEqual([]);
  });

  it('moves a line into the week as an open goal', async () => {
    const g = await addGoal(WEEK, { text: 'existing' });
    const line = await addTask(FRI, { text: 'book flights' });
    const goal = await pageLineToGoal(line.id, WEEK, g.id, null);
    expect(goal).toMatchObject({ week: WEEK, text: 'book flights', done: false });
    expect((await listWeek(WEEK)).map((x) => x.text)).toEqual(['existing', 'book flights']);
    expect((await db.tasks.get(line.id))!.deleted).toBe(true);
  });

  // A goal has no project: the step would leave its board for good.
  it('refuses to move a project step into the week', async () => {
    const step = makeTask({ day: FRI, projectId: 'p1', stage: 'doing', stepPosition: 'a0' });
    await db.tasks.add(step);
    expect(await pageLineToGoal(step.id, WEEK, null, null)).toBeNull();
    expect(await db.tasks.get(step.id)).toMatchObject({ deleted: false, updatedAt: step.updatedAt });
    expect(await listWeek(WEEK)).toHaveLength(0);
  });

  it('writes nothing when the line was already moved', async () => {
    const line = await addTask(FRI, { text: 'once' });
    await taskToDay(line.id, TODAY, null, null);
    expect(await taskToDay(line.id, TODAY, null, null)).toBeNull();
    expect(await pageLineToGoal(line.id, WEEK, null, null)).toBeNull();
    expect(await listDay(TODAY)).toHaveLength(1);
    expect(await listWeek(WEEK)).toHaveLength(0);
  });
});

describe('binPage', () => {
  it('marks the day binned and soft-deletes its remaining lines', async () => {
    const open = await addTask(FRI, { text: 'open' });
    await binPage(FRI);
    expect(await db.days.get(FRI)).toMatchObject({ binned: true });
    expect((await db.tasks.get(open.id))!.deleted).toBe(true);
    expect(await listOldPages(TODAY)).toEqual([]);
  });

  it('binning a page takes a project step off the page but keeps it on its board', async () => {
    await db.tasks.add(makeTask({ id: 'step', day: '2026-10-01', projectId: 'p1', stage: 'doing', stepPosition: 'a0' }));
    await binPage('2026-10-01');
    const row = (await db.tasks.get('step'))!;
    expect(row.deleted).toBe(false);
    expect(row.day).toBeNull();
  });
});

describe('pageLineToTodayEnd', () => {
  it('moves an old line to the end of today and soft-deletes the original', async () => {
    await addTask(TODAY, { text: 'a' });
    await addTask(TODAY, { text: 'b' });
    const line = await addTask(FRI, { text: 'call bank' });
    await pageLineToTodayEnd(line.id, TODAY);
    expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['a', 'b', 'call bank']);
    expect((await db.tasks.get(line.id))!.deleted).toBe(true);
  });

  it('makes it the only line when today is empty', async () => {
    const line = await addTask(FRI, { text: 'call bank' });
    await pageLineToTodayEnd(line.id, TODAY);
    expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['call bank']);
  });
});

describe('pageLineToTodayEnd under fast taps', () => {
  it('two quick moves land in order with different positions', async () => {
    await addTask(TODAY, { text: 'a' });
    const x = await addTask(FRI, { text: 'call bank' });
    const y = await addTask(FRI, { text: 'tax form' });
    await Promise.all([pageLineToTodayEnd(x.id, TODAY), pageLineToTodayEnd(y.id, TODAY)]);
    const rows = await listDay(TODAY);
    expect(new Set(rows.map((t) => t.position)).size).toBe(3);
    expect(rows.map((t) => t.text)).toEqual(['a', 'call bank', 'tax form']);
  });
});

describe('binning an old line', () => {
  it('hides the page once its last line is binned, and undo brings the page back', async () => {
    const line = await addTask(FRI, { text: 'call bank' });
    await deleteTask(line.id);
    expect(await listOldPages(TODAY)).toEqual([]);
    await restoreTask(line.id);
    expect((await listOldPages(TODAY)).map((p) => p.lines.map((l) => l.text))).toEqual([['call bank']]);
  });
});

describe('groups on old pages', () => {
  const YESTERDAY = '2026-10-19';
  beforeEach(async () => {
    await db.tasks.clear();
    await db.days.clear();
  });

  it('> on an old main line takes its open details; a detail shown alone goes alone, as an ordinary line', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: YESTERDAY, position: 'a0', text: 'A' }),
      makeTask({ id: 'a1', day: YESTERDAY, position: 'a1', indent: 1, text: 'a1' }),
      // Finished before that day ended, so the old page shows its open detail alone.
      makeTask({ id: 'B', day: YESTERDAY, position: 'a2', text: 'B', done: true, doneAt: '2026-10-19T05:00:00.000Z' }),
      makeTask({ id: 'b1', day: YESTERDAY, position: 'a3', indent: 1, text: 'b1' }),
    ]);
    expect((await listOldPages(TODAY))[0].lines.map((l) => l.id)).toEqual(['A', 'a1', 'b1']);
    await pageLineToTodayEnd('A', TODAY);
    await pageLineToTodayEnd('b1', TODAY);
    expect((await listDay(TODAY)).map((t) => `${t.text}${t.indent ? '>' : ''}`)).toEqual(['A', 'a1>', 'b1']);
  });

  it('refuses to make a group a week goal', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: YESTERDAY, position: 'a0' }),
      makeTask({ id: 'a1', day: YESTERDAY, position: 'a1', indent: 1 }),
    ]);
    expect(await pageLineToGoal('A', '2026-10-19', null, null)).toBeNull();
    expect((await db.tasks.get('A'))!.deleted).toBe(false);
  });
});

describe('old page groups come from the whole day', () => {
  const DAYX = '2026-10-19';
  beforeEach(async () => {
    await db.tasks.clear();
    await db.days.clear();
  });

  it('gives each shown main line its details from the full day, not from the lines shown', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAYX, position: 'a0', text: 'A' }),
      // M was finished before the day ended, so the old page shows A then m1, but m1 is M's detail.
      makeTask({ id: 'M', day: DAYX, position: 'a1', text: 'M', done: true, doneAt: '2026-10-19T05:00:00.000Z' }),
      makeTask({ id: 'm1', day: DAYX, position: 'a2', indent: 1, text: 'm1' }),
      makeTask({ id: 'X', day: DAYX, position: 'a3', text: 'X' }),
      makeTask({ id: 'x1', day: DAYX, position: 'a4', indent: 1, text: 'x1' }),
    ]);
    const [old] = await listOldPages(TODAY);
    expect(old.lines.map((l) => l.id)).toEqual(['A', 'm1', 'X', 'x1']);
    expect(old.groups.A).toBeUndefined();
    expect(old.groups.X.map((d) => d.id)).toEqual(['x1']);
  });

  it('lets a main line whose details are all crossed off become a week goal', async () => {
    await db.tasks.bulkAdd([
      makeTask({ id: 'A', day: DAYX, position: 'a0' }),
      makeTask({ id: 'a1', day: DAYX, position: 'a1', indent: 1, done: true, doneAt: '2026-10-19T05:00:00.000Z' }),
    ]);
    expect(await pageLineToGoal('A', '2026-10-19', null, null)).not.toBeNull();
    expect((await db.tasks.get('a1'))!).toMatchObject({ deleted: false, indent: 0 });
  });
});
