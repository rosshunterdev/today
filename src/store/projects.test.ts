import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import { addProject, archiveProject, deleteProject, listArchived, listProjects, moveProject, renameProject, restoreProject, setProjectNotes } from './projects';
import { addStep } from './steps';

const names = async () => (await listProjects()).map((p) => p.name);

beforeEach(async () => {
  await Promise.all([db.projects.clear(), db.tasks.clear()]);
});

describe('projects store', () => {
  it('adds projects to the end, in order', async () => {
    await addProject('Vonuts');
    await addProject('Moving to Australia');
    expect(await names()).toEqual(['Vonuts', 'Moving to Australia']);
  });

  it('renames, keeps notes, and stamps updatedAt on every write', async () => {
    const p = await addProject('Vonut');
    await renameProject(p.id, 'Vonuts');
    await setProjectNotes(p.id, 'logo first');
    const row = (await db.projects.get(p.id))!;
    expect(row.name).toBe('Vonuts');
    expect(row.notes).toBe('logo first');
    expect(row.updatedAt >= p.updatedAt).toBe(true);
  });

  it('reorders by dropping between two projects', async () => {
    const a = await addProject('a');
    const b = await addProject('b');
    const c = await addProject('c');
    await moveProject(c.id, a.id, b.id);
    expect(await names()).toEqual(['a', 'c', 'b']);
  });

  it('archives to the Archive list and restores to the end of the overview', async () => {
    const a = await addProject('a');
    await addProject('b');
    await archiveProject(a.id);
    expect(await names()).toEqual(['b']);
    expect((await listArchived()).map((p) => p.name)).toEqual(['a']);
    await restoreProject(a.id);
    expect(await names()).toEqual(['b', 'a']);
  });

  it('deletes a project and all its steps, softly', async () => {
    const p = await addProject('gone');
    const s = await addStep(p.id, 'step');
    await deleteProject(p.id);
    expect(await names()).toEqual([]);
    expect((await db.projects.get(p.id))!.deleted).toBe(true);
    expect((await db.tasks.get(s.id))!.deleted).toBe(true);
  });
});
