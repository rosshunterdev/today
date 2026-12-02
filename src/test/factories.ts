import type { Goal, Project, Task } from '../model';

let n = 0;

export function makeTask(overrides: Partial<Task> = {}): Task {
  n += 1;
  return {
    id: `task-${n}`,
    day: '2026-10-01',
    text: `task ${n}`,
    done: false,
    doneAt: null,
    position: 'a0',
    indent: 0,
    mark: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    deleted: false,
    ...overrides,
  };
}

export function makeGoal(overrides: Partial<Goal> = {}): Goal {
  n += 1;
  return {
    id: `goal-${n}`,
    week: '2026-10-12',
    text: `goal ${n}`,
    done: false,
    doneAt: null,
    position: 'a0',
    createdAt: '2026-10-12T00:00:00.000Z',
    updatedAt: '2026-10-12T00:00:00.000Z',
    deleted: false,
    ...overrides,
  };
}

export function makeProject(overrides: Partial<Project> = {}): Project {
  n += 1;
  return {
    id: `project-${n}`,
    name: `project ${n}`,
    notes: '',
    position: 'a0',
    archived: false,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
    deleted: false,
    ...overrides,
  };
}
