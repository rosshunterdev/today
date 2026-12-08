import Dexie, { type EntityTable, type Table } from 'dexie';
import type { Task, DayRecord, Goal, WeekRecord, Project, Field } from '../model';
import { coreField, EPOCH } from '../board/defaults';
import { pageLines } from '../day/pages';

// Sync bookkeeping on every row: dirty (0/1, indexable) while updatedAt differs from syncedAt,
// the updatedAt the server last confirmed. Kept out of the model: the UI never sees it.
export interface SyncFields {
  dirty?: 0 | 1;
  syncedAt?: string | null;
}

export interface MetaRecord {
  key: string;
  value: string;
}

export const db = new Dexie('today') as Dexie & {
  tasks: EntityTable<Task & SyncFields, 'id'>;
  days: EntityTable<DayRecord & SyncFields, 'day'>;
  goals: EntityTable<Goal & SyncFields, 'id'>;
  weeks: EntityTable<WeekRecord & SyncFields, 'week'>;
  meta: EntityTable<MetaRecord, 'key'>;
  projects: EntityTable<Project & SyncFields, 'id'>;
  fields: EntityTable<Field & SyncFields, 'id'>;
};

db.version(1).stores({
  tasks: 'id, day, updatedAt',
  days: 'day, updatedAt',
});

// v2: week goals. Existing tables are unchanged; listed again so the full schema reads in one place.
db.version(2).stores({
  tasks: 'id, day, updatedAt',
  days: 'day, updatedAt',
  goals: 'id, week, updatedAt',
  weeks: 'week, updatedAt',
});

// v3: pinned old pages replace the day leftovers note. Days the note already dealt with are binned,
// so tasks it copied forward don't come back as duplicate pages.
db.version(3)
  .stores({
    tasks: 'id, day, updatedAt',
    days: 'day, updatedAt',
    goals: 'id, week, updatedAt',
    weeks: 'week, updatedAt',
  })
  .upgrade(async (tx) => {
    const now = new Date().toISOString();
    const days = tx.table('days');
    const handled = (await days.toArray()).filter((r) => r.leftoversDismissed).map((r) => r.day as string).sort();
    await days.toCollection().modify((r) => {
      delete r.leftoversDismissed;
      r.binned = false;
      r.updatedAt = now;
    });
    const last = handled[handled.length - 1];
    if (!last) return;
    const earlier: Task[] = await tx.table('tasks').where('day').below(last).toArray();
    const toBin = [...new Set(earlier.map((t) => t.day as string))].filter((day) => pageLines(earlier, day).length > 0);
    await days.bulkPut(toBin.map((day) => ({ day, binned: true, updatedAt: now })));
  });

// v4: sync. Every row starts dirty (nothing has reached the server yet); meta holds the owner and pull watermarks.
db.version(4)
  .stores({
    tasks: 'id, day, updatedAt, dirty',
    days: 'day, updatedAt, dirty',
    goals: 'id, week, updatedAt, dirty',
    weeks: 'week, updatedAt, dirty',
    meta: 'key',
  })
  .upgrade(async (tx) => {
    for (const name of ['tasks', 'days', 'goals', 'weeks']) {
      await tx.table(name).toCollection().modify((r) => {
        r.dirty = 1;
        r.syncedAt = null;
      });
    }
  });

// v5: projects. A project step is a task with a projectId; its day is null until it is sent to a day,
// and IndexedDB leaves null out of the day index, so every day query skips it.
// An older app version may already have pulled steps and stored them without their project columns,
// clean, behind the tasks watermark: forgetting that watermark pulls every task once more.
db.version(5)
  .stores({
    tasks: 'id, day, updatedAt, dirty, projectId',
    days: 'day, updatedAt, dirty',
    goals: 'id, week, updatedAt, dirty',
    weeks: 'week, updatedAt, dirty',
    meta: 'key',
    projects: 'id, updatedAt, dirty',
  })
  .upgrade(async (tx) => {
    await tx.table('meta').delete('pulled:tasks'); // watermarkKey('tasks') in syncState.ts
  });

// v6: fields (D-049). Every undated line that isn't a project step moves into an "Admin" field, so Admin becomes one
// field among many, and Today and This week get rows of their own for their place on the board. Rows written here are
// marked dirty by hand. Forgetting the tasks watermark pulls every task once more, in case an older version stored
// some without their field.
db.version(6)
  .stores({
    tasks: 'id, day, updatedAt, dirty, projectId, fieldId',
    days: 'day, updatedAt, dirty',
    goals: 'id, week, updatedAt, dirty',
    weeks: 'week, updatedAt, dirty',
    meta: 'key',
    projects: 'id, updatedAt, dirty',
    fields: 'id, updatedAt, dirty',
  })
  .upgrade(async (tx) => {
    const dirty = (f: Field) => ({ ...f, dirty: 1 as const, syncedAt: null });
    // Seeds carry the epoch, not now: every device makes the same rows, and one that seeds last must not overwrite
    // an edit (a renamed Admin) that another device already pushed. They stay dirty, so they go up if the server has none.
    await tx.table('fields').bulkPut([dirty(coreField('today', EPOCH)), dirty(coreField('week', EPOCH))]);
    const tasks = tx.table('tasks');
    // Deleted rows stay as they are: a tombstone has nothing to show in a field, and re-stamping it would push it again.
    const isLoose = (t: Task) => !t.deleted && t.day == null && !t.projectId && !t.fieldId;
    if ((await tasks.filter(isLoose).count()) > 0) {
      await tx.table('fields').put(dirty(coreField('admin', EPOCH)));
      // Stamp each job one millisecond after its own last write, not now. The watermark reset below pulls every task
      // again, and a "now" stamp would beat a copy another device crossed off or moved since, bringing the job back.
      // Just after its own write, an unchanged server copy still loses (so field_id goes up) and any real edit wins.
      await tasks.filter(isLoose).modify((t: Task & { dirty?: 1 }) => {
        t.fieldId = 'admin';
        t.updatedAt = new Date(Date.parse(t.updatedAt) + 1).toISOString();
        t.dirty = 1;
      });
    }
    await tx.table('meta').delete('pulled:tasks'); // watermarkKey('tasks') in syncState.ts
  });

// A new database starts with Today and This week (an upgraded one gets them above). Dexie waits only for a promise
// that populate returns, so the bulkAdd is returned.
db.on('populate', (tx) => {
  return tx.table('fields').bulkAdd([coreField('today', EPOCH), coreField('week', EPOCH)].map((f) => ({ ...f, dirty: 1, syncedAt: null })));
});

// Every store write already sets updatedAt, so dirtiness follows from it here and no store function changes.
type Synced = SyncFields & { updatedAt: string };
for (const table of [db.tasks, db.days, db.goals, db.weeks, db.projects, db.fields] as unknown as Table<Synced>[]) {
  table.hook('creating', (_key, obj) => {
    obj.dirty = obj.updatedAt === obj.syncedAt ? 0 : 1;
  });
  table.hook('updating', (mods, _key, obj) => {
    const changes = mods as Partial<Synced>;
    const updatedAt = 'updatedAt' in changes ? changes.updatedAt : obj.updatedAt;
    const syncedAt = 'syncedAt' in changes ? changes.syncedAt : obj.syncedAt;
    return { dirty: updatedAt === syncedAt ? 0 : 1 };
  });
}
