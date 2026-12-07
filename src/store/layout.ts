// How wide screens share the book between Today and the week: the week's share of the width, and whether it is folded to a strip.
// A folded week keeps its share, so it opens back to the width it had.
export type Split = { share: number; folded: boolean };

// Today 1.3 to the week's 1: the layout before the split could move.
export const DEFAULT_SPLIT: Split = { share: 1 / 2.3, folded: false };

const KEY = 'today.split';

// A choice per device, like the theme, so it lives in localStorage rather than the synced database.
// Storage can be blocked (private browsing); the divider then still works for this visit.
export function getSplit(): Split {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return DEFAULT_SPLIT;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return DEFAULT_SPLIT;
    const { share, folded } = value as Record<string, unknown>;
    if (typeof share !== 'number' || !(share > 0 && share < 1) || typeof folded !== 'boolean') return DEFAULT_SPLIT;
    return { share, folded };
  } catch {
    return DEFAULT_SPLIT;
  }
}

export function setSplit(split: Split): void {
  try {
    if (split.share === DEFAULT_SPLIT.share && split.folded === DEFAULT_SPLIT.folded) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(split));
  } catch {
    // Blocked storage: nowhere to remember it.
  }
}
