import type { Table } from 'dexie';
import { db, type SyncFields } from './db';
import { KEY, type LocalRow, type TableName } from '../sync/rows';
import { positionRepairs } from '../order/repair';
import { listField, nowIso } from './tasks';
import { coreField, EPOCH, FIELD_ID } from '../board/defaults';

export type { TableName } from '../sync/rows';

// Days and weeks first: a page's binned flag lands before its lines do.
// Projects before tasks: a board exists before its steps.
// Fields before tasks: a field exists before its lines.
export const SYNC_TABLES: TableName[] = ['days', 'weeks', 'projects', 'fields', 'tasks', 'goals'];

type Stored = LocalRow & SyncFields;
const table = (name: TableName) => db.table(name) as Table<Stored, string>;

// Last write wins per row, on updatedAt. A pulled row is stored as synced (syncedAt = updatedAt), so it's clean.
// A server row with the same updatedAt is the same write, and it is taken too: an older app version
// may have stored that write without the columns it didn't know (a step's project), and the server has them all.
export function applyPulled(name: TableName, pulled: readonly { updatedAt: string }[]): Promise<void> {
  const rows = pulled as LocalRow[];
  const t = table(name);
  return db.transaction('rw', t, async () => {
    const local = await t.bulkGet(rows.map((r) => r[KEY[name]] as string));
    const take: Stored[] = [];
    for (const [i, row] of rows.entries()) {
      const mine = local[i];
      if (!mine || row.updatedAt >= mine.updatedAt) take.push({ ...row, syncedAt: row.updatedAt });
    }
    await t.bulkPut(take);
  });
}

export async function dirtyRows(name: TableName): Promise<LocalRow[]> {
  return table(name).where('dirty').equals(1).toArray();
}

// Only rows unchanged since they were read count as synced: an edit made during the push stays dirty.
export function markPushed(name: TableName, rows: LocalRow[]): Promise<void> {
  const t = table(name);
  return db.transaction('rw', t, async () => {
    const keys = rows.map((r) => r[KEY[name]] as string);
    const now = await t.bulkGet(keys);
    for (const [i, row] of rows.entries()) {
      if (now[i]?.updatedAt === row.updatedAt) await t.update(keys[i], { syncedAt: row.updatedAt });
    }
  });
}

// Also repairs each field in `fields`, when a pulled row may have joined its list.
export function repairPositions(days: string[], weeks: string[], fields: string[] = []): Promise<void> {
  return db.transaction('rw', db.tasks, db.goals, async () => {
    const now = nowIso();
    for (const day of days) {
      const live = (await db.tasks.where('day').equals(day).toArray()).filter((t) => !t.deleted);
      for (const m of positionRepairs(live)) await db.tasks.update(m.id, { position: m.position, updatedAt: now });
    }
    for (const fieldId of fields) {
      for (const m of positionRepairs(await listField(fieldId))) await db.tasks.update(m.id, { position: m.position, updatedAt: now });
    }
    for (const week of weeks) {
      const live = (await db.goals.where('week').equals(week).toArray()).filter((g) => !g.deleted);
      for (const m of positionRepairs(live)) await db.goals.update(m.id, { position: m.position, updatedAt: now });
    }
  });
}

// Keeps every undated line in a live field after a pull (D-049):
// - a line from an older app version (no day, no project, no field) joins Admin;
// - a line whose field never arrived gets that field back (Admin, or an untitled field);
// - a line last written before its field was deleted is binned, as deleting the field would have done.
// A stand-in field is stamped with the epoch, not now: it is dirty so it still goes up if the server has no row, but a
// real row (the field's own device may be a pull behind) always wins over it. A line written at or after the field's
// deletion is left alone, since it is most likely a restore whose field row hasn't arrived yet.
// Returns the fields whose lists changed, for position repair.
export function repairFields(): Promise<string[]> {
  return db.transaction('rw', db.tasks, db.fields, async () => {
    const now = nowIso();
    const touched = new Set<string>();
    const loose = await db.tasks.filter((t) => t.day == null && !t.projectId && !t.deleted).toArray();
    for (const t of loose) {
      let fieldId = t.fieldId;
      if (!fieldId) {
        fieldId = FIELD_ID.admin;
        await db.tasks.update(t.id, { fieldId, updatedAt: now });
        touched.add(fieldId);
      }
      const field = await db.fields.get(fieldId);
      if (!field) {
        await db.fields.put(fieldId === FIELD_ID.admin ? coreField('admin', EPOCH) : { ...coreField('admin', EPOCH), id: fieldId, title: '' });
        touched.add(fieldId);
      } else if (field.deleted && t.updatedAt < field.updatedAt) {
        await db.tasks.update(t.id, { deleted: true, updatedAt: now });
      }
    }
    return [...touched];
  });
}

export async function countDirty(): Promise<number> {
  const counts = await Promise.all(SYNC_TABLES.map((name) => table(name).where('dirty').equals(1).count()));
  return counts.reduce((a, b) => a + b, 0);
}

const OWNER = 'owner';

export async function getOwner(): Promise<string | null> {
  return (await db.meta.get(OWNER))?.value ?? null;
}

async function countLiveLines(): Promise<number> {
  const [tasks, goals, projects] = await Promise.all([
    db.tasks.filter((t) => !t.deleted).count(),
    db.goals.filter((g) => !g.deleted).count(),
    db.projects.filter((p) => !p.deleted).count(),
  ]);
  return tasks + goals + projects;
}

// Lines are never added to an account without asking.
export async function claimDevice(userId: string): Promise<'ready' | 'ask'> {
  if ((await getOwner()) === userId) return 'ready';
  if ((await countLiveLines()) > 0) return 'ask';
  await removeLocalLines(userId);
  return 'ready';
}

export function keepLocalLines(userId: string): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    for (const name of SYNC_TABLES) await table(name).toCollection().modify({ syncedAt: null });
    await db.meta.clear();
    await db.meta.put({ key: OWNER, value: userId });
  });
}

export function removeLocalLines(userId: string): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    await db.meta.put({ key: OWNER, value: userId });
  });
}

export function wipeLocal(): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
}

const watermarkKey = (name: TableName) => `pulled:${name}`;

export async function getWatermark(name: TableName): Promise<string | null> {
  return (await db.meta.get(watermarkKey(name)))?.value ?? null;
}

export async function setWatermark(name: TableName, iso: string): Promise<void> {
  await db.meta.put({ key: watermarkKey(name), value: iso });
}
