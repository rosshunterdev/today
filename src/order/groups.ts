import { isHeading } from '../heading';
import { positionsBetween } from './position';

// A group is read from page order, never stored (D-047): a main line (indent 0) owns the indented lines
// straight under it, up to the next main line or heading. An indented line with no main line above it
// (top of the page, or under a heading) is loose and acts as an ordinary line.
export type Role = 'heading' | 'main' | 'detail' | 'loose';

export interface GroupLine {
  id: string;
  text: string;
  indent?: 0 | 1;
}

export function roles(lines: GroupLine[]): Role[] {
  let inGroup = false;
  return lines.map((line) => {
    if (isHeading(line.text)) {
      inGroup = false;
      return 'heading';
    }
    if ((line.indent ?? 0) === 0) {
      inGroup = true;
      return 'main';
    }
    return inGroup ? 'detail' : 'loose';
  });
}

export function roleOf(lines: GroupLine[], id: string): Role | null {
  const i = lines.findIndex((l) => l.id === id);
  return i < 0 ? null : roles(lines)[i];
}

// A main line and its details in page order; any other line alone; nothing when the id isn't on the page.
export function groupOf<T extends GroupLine>(lines: T[], id: string): T[] {
  const i = lines.findIndex((l) => l.id === id);
  if (i < 0) return [];
  const r = roles(lines);
  if (r[i] !== 'main') return [lines[i]];
  let end = i + 1;
  while (end < lines.length && r[end] === 'detail') end++;
  return lines.slice(i, end);
}

export const detailsOf = <T extends GroupLine>(lines: T[], id: string): T[] => groupOf(lines, id).slice(1);

// How a move lands: a block (main line, group, heading) or a lone indented line.
export const kindOf = (role: Role, count: number): 'block' | 'detail' =>
  count > 1 || role === 'main' || role === 'heading' ? 'block' : 'detail';

// The index in `lines` (the page without the moving lines) a move goes before. prevId wins; a neighbour that has
// gone (a sync moved it mid-drag) falls back to the other, then to the end.
export function indexFor(lines: GroupLine[], prevId: string | null, nextId: string | null): number {
  if (prevId) {
    const i = lines.findIndex((l) => l.id === prevId);
    if (i >= 0) return i + 1;
  }
  if (nextId) {
    const i = lines.findIndex((l) => l.id === nextId);
    if (i >= 0) return i;
  }
  return prevId ? lines.length : 0;
}

// Where a group goes back after an undo: its old places, unless a line has taken one of them or sits between them
// since. Then all of its lines go together, just before that line, so an undo never splits a group (D-047).
export function placeBack(old: string[], live: { position: string }[]): string[] {
  const first = old[0];
  const last = old[old.length - 1];
  if (!live.some((t) => t.position >= first && t.position <= last)) return old;
  const before = live.filter((t) => t.position < first).pop()?.position ?? null;
  const after = live.find((t) => t.position >= first)?.position ?? null;
  return positionsBetween(before, after, old.length);
}

// Where a move really lands, and the indent a lone indented line ends with (null: keep each line's own).
// A block never lands among a group's details: it goes after them, so it never splits a group.
// A lone indented line stays indented when the line just above or below is a detail; otherwise it stands alone.
// Sent to the end of a page (>, the Admin tray, a drop on a list or corner), it always stands alone.
export function landing(
  lines: GroupLine[],
  index: number,
  kind: 'block' | 'detail',
  end = false,
): { index: number; indent: 0 | 1 | null } {
  if (end) return { index: lines.length, indent: kind === 'block' ? null : 0 };
  const r = roles(lines);
  if (kind === 'detail') return { index, indent: r[index - 1] === 'detail' || r[index] === 'detail' ? 1 : 0 };
  let i = index;
  while (r[i] === 'detail') i++;
  return { index: i, indent: null };
}
