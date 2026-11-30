import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import { addStep, listSteps, moveStep, nextTasks, sendToToday } from './steps';
import { addTask, listDay, setDone, taskToDay } from './tasks';
import { toBoard } from '../project/board';

const P = 'p1';
const TODAY = '2026-11-30';
const ids = async () => {
  const b = toBoard(await listSteps(P));
  return { todo: b.todo.map((t) => t.text), doing: b.doing.map((t) => t.text), done: b.done.map((t) => t.text) };
};

beforeEach(async () => {
  await Promise.all([db.projects.clear(), db.tasks.clear()]);
});

describe('steps store', () => {
  it('adds steps to the end of To Do, with no day', async () => {
    const a = await addStep(P, 'a');
    await addStep(P, 'b');
    expect(await ids()).toEqual({ todo: ['a', 'b'], doing: [], done: [] });
    expect(a.day).toBeNull();
    expect(a.stage).toBe('todo');
  });

  it('keeps one Doing card: a new one sends the old one to the top of To Do', async () => {
    const a = await addStep(P, 'a');
    const b = await addStep(P, 'b');
    await addStep(P, 'c');
    await moveStep(a.id, 'doing', null, null);
    await moveStep(b.id, 'doing', null, null);
    expect(await ids()).toEqual({ todo: ['a', 'c'], doing: ['b'], done: [] });
  });

  it('reorders within To Do', async () => {
    const a = await addStep(P, 'a');
    const b = await addStep(P, 'b');
    const c = await addStep(P, 'c');
    await moveStep(c.id, 'todo', a.id, b.id);
    expect((await ids()).todo).toEqual(['a', 'c', 'b']);
  });

  it('moving to Done crosses the step off', async () => {
    const a = await addStep(P, 'a');
    await moveStep(a.id, 'done', null, null);
    const row = (await db.tasks.get(a.id))!;
    expect(row.done).toBe(true);
    expect(row.doneAt).not.toBeNull();
  });

  it('sends a step to the end of today, keeping it Doing', async () => {
    await addTask(TODAY, { text: 'already here' });
    const a = await addStep(P, 'a');
    await moveStep(a.id, 'doing', null, null);
    await sendToToday(a.id, TODAY);
    expect((await listDay(TODAY)).map((t) => t.text)).toEqual(['already here', 'a']);
    expect((await ids()).doing).toEqual(['a']);
  });

  it('crossing a sent step off on Today moves it to Done; uncrossing puts it at the top of To Do', async () => {
    await addStep(P, 'first');
    const a = await addStep(P, 'a');
    await moveStep(a.id, 'doing', null, null);
    await sendToToday(a.id, TODAY);
    await setDone(a.id, true);
    expect((await ids()).done).toEqual(['a']);
    await setDone(a.id, false);
    expect(await ids()).toEqual({ todo: ['a', 'first'], doing: [], done: [] });
  });

  it('a step moved to another day stays on its board, still Doing', async () => {
    const a = await addStep(P, 'a');
    await moveStep(a.id, 'doing', null, null);
    await sendToToday(a.id, TODAY);
    const moved = (await taskToDay(a.id, '2026-12-01', null, null))!;
    expect(moved.projectId).toBe(P);
    expect(await ids()).toEqual({ todo: [], doing: ['a'], done: [] });
  });

  it('a crossed-off step moved to another day reopens at the top of To Do, leaving the Doing card alone', async () => {
    await addStep(P, 'first');
    const a = await addStep(P, 'a');
    const b = await addStep(P, 'b');
    await moveStep(a.id, 'doing', null, null);
    await sendToToday(a.id, TODAY);
    await setDone(a.id, true);
    await moveStep(b.id, 'doing', null, null);
    const moved = (await taskToDay(a.id, '2026-12-01', null, null))!;
    expect(moved).toMatchObject({ done: false, stage: 'todo', projectId: P });
    expect(await ids()).toEqual({ todo: ['a', 'first'], doing: ['b'], done: [] });
  });

  it('uncrossing a step that is not crossed off changes nothing', async () => {
    const a = await addStep(P, 'a');
    const b = await addStep(P, 'b');
    await moveStep(a.id, 'doing', null, null);
    const [doing, todo] = [(await db.tasks.get(a.id))!, (await db.tasks.get(b.id))!];
    await setDone(a.id, false);
    await setDone(b.id, false);
    expect(await db.tasks.get(a.id)).toEqual(doing);
    expect(await db.tasks.get(b.id)).toEqual(todo);
  });

  it('a move with no neighbours goes to the end of the column', async () => {
    const a = await addStep(P, 'a');
    await addStep(P, 'b');
    await addStep(P, 'c');
    await moveStep(a.id, 'doing', null, null);
    await moveStep(a.id, 'todo', null, null);
    expect((await ids()).todo).toEqual(['b', 'c', 'a']);
  });

  it('gives each project its next task', async () => {
    const a = await addStep(P, 'a');
    await addStep('p2', 'waiting');
    await moveStep(a.id, 'doing', null, null);
    const next = await nextTasks([P, 'p2', 'p3']);
    expect(next.get(P)).toMatchObject({ task: { text: 'a' }, waiting: false });
    expect(next.get('p2')).toMatchObject({ task: { text: 'waiting' }, waiting: true });
    expect(next.has('p3')).toBe(false);
  });
});
