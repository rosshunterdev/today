import { describe, it, expect } from 'vitest';
import { fromServer, normaliseTime, toServer } from './rows';
import { makeGoal, makeProject, makeTask } from '../test/factories';

describe('normaliseTime', () => {
  it.each([
    ['2026-10-25T01:02:03.456+00:00', '2026-10-25T01:02:03.456Z'],
    ['2026-10-25T01:02:03+00:00', '2026-10-25T01:02:03.000Z'],
    ['2026-10-25T01:02:03.45+00:00', '2026-10-25T01:02:03.450Z'],
    ['2026-10-25T01:02:03.456789+00:00', '2026-10-25T01:02:03.456Z'],
    ['2026-10-25T01:02:03.456+00', '2026-10-25T01:02:03.456Z'],
    ['2026-10-25T14:02:03.456+13:00', '2026-10-25T01:02:03.456Z'],
    ['2026-10-25T01:02:03.456Z', '2026-10-25T01:02:03.456Z'],
  ])('%s → %s', (input, out) => {
    expect(normaliseTime(input)).toBe(out);
  });

  it('refuses something that is not a time', () => {
    expect(() => normaliseTime('yesterday')).toThrow();
  });
});

describe('codecs', () => {
  it('sends a task in snake_case, without sync bookkeeping', () => {
    const task = { ...makeTask({ id: 't1', doneAt: null }), dirty: 1, syncedAt: null };
    expect(toServer('tasks', task)).toEqual({
      id: 't1',
      day: '2026-10-01',
      text: task.text,
      done: false,
      done_at: null,
      position: 'a0',
      indent: 0,
      mark: null,
      notes: '',
      project_id: null,
      stage: null,
      step_position: null,
      field_id: null,
      created_at: '2026-10-01T00:00:00.000Z',
      updated_at: '2026-10-01T00:00:00.000Z',
      deleted: false,
    });
  });

  it('sends an empty note for rows written before notes existed', () => {
    const goal = makeGoal();
    delete goal.notes;
    expect(toServer('goals', goal).notes).toBe('');
  });

  it('reads a server row back into the local shape with normalised times', () => {
    const row = {
      user_id: 'u1',
      week: '2026-10-19',
      leftovers_dismissed: true,
      updated_at: '2026-10-25T01:02:03+00:00',
      server_updated_at: '2026-10-25T01:02:04.123456+00:00',
    };
    expect(fromServer('weeks', row)).toEqual({ week: '2026-10-19', leftoversDismissed: true, updatedAt: '2026-10-25T01:02:03.000Z' });
  });

  it('sends a project step with its project fields, and an undated step with a null day', () => {
    const step = makeTask({ id: 's1', day: null, projectId: 'p1', stage: 'doing', stepPosition: 'a1' });
    expect(toServer('tasks', step)).toMatchObject({ day: null, project_id: 'p1', stage: 'doing', step_position: 'a1' });
  });

  it('sends missing project fields on an old line as null', () => {
    expect(toServer('tasks', makeTask())).toMatchObject({ project_id: null, stage: null, step_position: null });
  });

  it('round-trips a project', () => {
    const project = makeProject({ id: 'p1', name: 'Vonuts', notes: 'logo first' });
    const server = { ...toServer('projects', project), user_id: 'u1', server_updated_at: '2026-11-30T00:00:00+00:00' };
    expect(fromServer('projects', server)).toEqual(project);
  });

  it('round-trips a task', () => {
    const task = makeTask({ mark: 'star', notes: 'note', done: true, doneAt: '2026-10-01T02:00:00.000Z', projectId: null, stage: null, stepPosition: null, fieldId: null });
    expect(fromServer('tasks', { ...toServer('tasks', task), server_updated_at: '2026-10-25T00:00:00+00:00' })).toEqual(task);
  });

  it('carries a field, its layout as an object, and a task’s field both ways', () => {
    const T = '2026-12-07T00:00:00.000Z';
    const f = { id: 'support', title: 'Support work', kind: 'lines', layout: { x: 7, y: 8, w: 5, h: 8 }, createdAt: T, updatedAt: T, deleted: false };
    expect(toServer('fields', f)).toEqual({ id: 'support', title: 'Support work', kind: 'lines', layout: { x: 7, y: 8, w: 5, h: 8 }, created_at: T, updated_at: T, deleted: false });
    expect(fromServer('fields', { ...toServer('fields', f), user_id: 'u', server_updated_at: T })).toEqual(f);
    expect(toServer('tasks', makeTask({ day: null, fieldId: 'support' }))).toMatchObject({ day: null, field_id: 'support' });
  });
});
