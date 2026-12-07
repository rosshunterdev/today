import type { Field, FieldKind, Layout } from '../model';

// The tiles every board starts with (D-049). Fixed ids, so two devices that make them offline make the same rows.
export const FIELD_ID = { today: 'today', week: 'week', admin: 'admin' } as const;
export type CoreFieldId = keyof typeof FIELD_ID;

export const DEFAULT_LAYOUT: Record<CoreFieldId, Layout> = {
  today: { x: 0, y: 0, w: 7, h: 16 },
  week: { x: 7, y: 0, w: 5, h: 8 },
  admin: { x: 7, y: 8, w: 5, h: 8 },
};

const TITLE: Record<CoreFieldId, string> = { today: 'Today', week: 'This week', admin: 'Admin' };
const KIND: Record<CoreFieldId, FieldKind> = { today: 'today', week: 'week', admin: 'lines' };

// The time for a field a device makes up (a seed, or a stand-in for a field that hasn't arrived). Older than any real
// write, so a real row from any device always replaces it, here and on the server.
export const EPOCH = new Date(0).toISOString();

export function coreField(id: CoreFieldId, now: string): Field {
  return { id, title: TITLE[id], kind: KIND[id], layout: { ...DEFAULT_LAYOUT[id] }, createdAt: now, updatedAt: now, deleted: false };
}
