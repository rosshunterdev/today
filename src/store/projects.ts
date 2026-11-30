import { db } from './db';
import type { Project } from '../model';
import { byPosition, positionBetween } from '../order/position';
import { nowIso } from './tasks';

async function all(): Promise<Project[]> {
  return (await db.projects.toArray()).filter((p) => !p.deleted).sort(byPosition);
}

export const listProjects = async () => (await all()).filter((p) => !p.archived);
export const listArchived = async () => (await all()).filter((p) => p.archived);
export const getProject = (id: string) => db.projects.get(id);

// Read-then-write in one transaction, as addTask: two quick adds can't claim one position.
export function addProject(name: string): Promise<Project> {
  return db.transaction('rw', db.projects, async () => {
    const last = (await listProjects()).pop();
    const now = nowIso();
    const project: Project = {
      id: crypto.randomUUID(),
      name,
      notes: '',
      position: positionBetween(last?.position ?? null, null),
      archived: false,
      createdAt: now,
      updatedAt: now,
      deleted: false,
    };
    await db.projects.add(project);
    return project;
  });
}

async function patch(id: string, changes: Partial<Project>): Promise<void> {
  await db.projects.update(id, { ...changes, updatedAt: nowIso() });
}

export const renameProject = (id: string, name: string) => patch(id, { name });
export const setProjectNotes = (id: string, notes: string) => patch(id, { notes });
export const archiveProject = (id: string) => patch(id, { archived: true });

// Back at the end of the overview: its old place may have been taken.
export function restoreProject(id: string): Promise<void> {
  return db.transaction('rw', db.projects, async () => {
    const last = (await listProjects()).pop();
    await patch(id, { archived: false, position: positionBetween(last?.position ?? null, null) });
  });
}

export function deleteProject(id: string): Promise<void> {
  return db.transaction('rw', db.projects, db.tasks, async () => {
    const now = nowIso();
    await db.projects.update(id, { deleted: true, updatedAt: now });
    await db.tasks.where('projectId').equals(id).modify({ deleted: true, updatedAt: now });
  });
}

export function moveProject(id: string, prevId: string | null, nextId: string | null): Promise<void> {
  return db.transaction('rw', db.projects, async () => {
    const prev = prevId ? await db.projects.get(prevId) : undefined;
    const next = nextId ? await db.projects.get(nextId) : undefined;
    await patch(id, { position: positionBetween(prev?.position ?? null, next?.position ?? null) });
  });
}
